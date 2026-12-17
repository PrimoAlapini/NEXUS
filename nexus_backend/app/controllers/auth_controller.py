"""Authentification : connexion, session, activation du compte et mot de passe."""

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, BackgroundTasks, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import Current, DbSession, client_ip
from app.core.cookies import (
    SESSION_COOKIE,
    clear_session_cookies,
    set_csrf_cookie,
    set_session_cookies,
)
from app.core.errors import ApiException, field_error
from app.core.mail import send_password_changed_mail, send_password_reset_mail
from app.core.security import hash_password, verify_password
from app.models.access import access_of, is_blocked
from app.models.credentials import (
    close_session,
    close_user_sessions,
    find_session,
    find_token,
    issue_token,
    new_csrf_token,
    open_session,
    password_problem,
)
from app.models.enums import AccountStatus, TokenPurpose
from app.models.journal import LOGIN_FAILED, PASSWORD_RESET_REQUESTED, count_recent, log_action
from app.models.user import User, UserToken
from app.views.auth import (
    AccountView,
    ActivationInput,
    ChangePasswordInput,
    ForgotPasswordInput,
    InvitationView,
    LoginInput,
    ResetPasswordInput,
    TokenInput,
)

router = APIRouter(prefix="/auth", tags=["auth"])

# Tentatives de connexion ratées tolérées, par fenêtre de 15 minutes.
LOGIN_WINDOW = timedelta(minutes=15)
MAX_FAILURES_PER_ACCOUNT = 5  # même adresse IP et même e-mail
MAX_FAILURES_PER_IP = 30

RESET_WINDOW = timedelta(hours=1)
MAX_RESETS_PER_ACCOUNT = 3
MAX_RESETS_PER_IP = 20

# Empreinte d'un mot de passe sans valeur : vérifiée quand le compte n'existe pas, pour que
# la durée de la réponse ne révèle pas quelles adresses ont un compte.
_DUMMY_HASH = hash_password(new_csrf_token())


def _too_many_attempts(window: timedelta) -> ApiException:
    seconds = int(window.total_seconds())
    return ApiException(
        429,
        f"Trop de tentatives. Réessayez dans {seconds // 60} minutes.",
        "too_many_attempts",
        {"Retry-After": str(seconds)},
    )


def _link_expired() -> ApiException:
    return ApiException(410, "Ce lien a expiré ou a déjà été utilisé.", "link_expired")


def _find_by_email(db: Session, email: str) -> User | None:
    return db.scalars(
        select(User).where(User.email == email, User.deleted_at.is_(None))
    ).one_or_none()


def _sign_in(db: Session, user: User, request: Request, response: Response) -> AccountView:
    """Ouvre une session neuve (celle du navigateur est remplacée) et pose les cookies."""
    previous = request.cookies.get(SESSION_COOKIE)
    if previous:
        close_session(db, previous)
    user.last_login_at = datetime.now(UTC)
    token, session = open_session(db, user, client_ip(request), request.headers.get("user-agent"))
    view = AccountView.of(user, access_of(db, user))
    db.commit()
    set_session_cookies(response, token, session.csrf_token)
    return view


# ── Session ──


@router.get("/csrf", status_code=204)
def csrf(request: Request, response: Response, db: DbSession) -> None:
    """Pose le cookie CSRF : celui de la session si elle existe, sinon un nouveau."""
    token = request.cookies.get(SESSION_COOKIE)
    found = find_session(db, token) if token else None
    set_csrf_cookie(response, found[0].csrf_token if found else new_csrf_token())


@router.post("/login")
def login(data: LoginInput, request: Request, response: Response, db: DbSession) -> AccountView:
    """Vérifie l'e-mail et le mot de passe, puis ouvre une session."""
    ip = client_ip(request)
    account_failures = count_recent(db, LOGIN_FAILED, LOGIN_WINDOW, ip_address=ip, email=data.email)
    ip_failures = count_recent(db, LOGIN_FAILED, LOGIN_WINDOW, ip_address=ip)
    if account_failures >= MAX_FAILURES_PER_ACCOUNT or ip_failures >= MAX_FAILURES_PER_IP:
        raise _too_many_attempts(LOGIN_WINDOW)

    user = _find_by_email(db, data.email)
    known_hash = user.password_hash if user else None
    password_ok = verify_password(data.password, known_hash or _DUMMY_HASH)
    if user is None or known_hash is None or not password_ok:
        log_action(db, LOGIN_FAILED, ip_address=ip, data={"email": data.email})
        db.commit()
        raise ApiException(401, "Adresse e-mail ou mot de passe incorrect.", "invalid_credentials")

    # Dit seulement à qui connaît le mot de passe : l'état d'un compte reste privé.
    if user.status is AccountStatus.DISABLED:
        raise ApiException(
            403,
            "Ce compte est désactivé. Contactez le Secrétaire Général de votre organisation.",
            "account_disabled",
        )
    if is_blocked(user):
        raise ApiException(
            403, "L'espace de votre organisation est désactivé.", "organisation_disabled"
        )

    log_action(db, "auth.login", actor=user, ip_address=ip)
    return _sign_in(db, user, request, response)


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: DbSession) -> None:
    """Ferme la session. Répond 204 même si elle avait déjà expiré."""
    token = request.cookies.get(SESSION_COOKIE)
    found = find_session(db, token) if token else None
    if token and found:
        log_action(db, "auth.logout", actor=found[1], ip_address=client_ip(request))
        close_session(db, token)
        db.commit()
    clear_session_cookies(response)


@router.get("/me")
def me(current: Current) -> AccountView:
    """Le compte connecté, ses rôles et son organisation. 401 sans session."""
    return AccountView.of(current.user, current.access)


# ── Activation du compte ──


def _find_invitation(db: Session, token: str) -> tuple[UserToken, User]:
    found = find_token(db, token, TokenPurpose.ACTIVATION)
    if found is None or found[1].status is not AccountStatus.INVITED or is_blocked(found[1]):
        raise _link_expired()
    return found


@router.post("/invitation")
def invitation(data: TokenInput, db: DbSession) -> InvitationView:
    """À qui s'adresse ce lien d'activation ? Le jeton passe dans le corps, pas dans l'adresse."""
    _, user = _find_invitation(db, data.token)
    return InvitationView(
        email=user.email, organisation=user.organisation.name if user.organisation else None
    )


@router.post("/activation")
def activate(
    data: ActivationInput, request: Request, response: Response, db: DbSession
) -> AccountView:
    """Active un compte invité puis ouvre sa session."""
    user_token, user = _find_invitation(db, data.token)
    if problem := password_problem(data.password, user.email):
        raise field_error("password", problem)

    now = datetime.now(UTC)
    user_token.used_at = now
    user.first_name = data.first_name
    user.last_name = data.last_name
    user.password_hash = hash_password(data.password)
    user.status = AccountStatus.ACTIVE
    user.activated_at = now
    log_action(db, "auth.account_activated", actor=user, ip_address=client_ip(request))
    return _sign_in(db, user, request, response)


# ── Mot de passe ──


@router.post("/password/forgot", status_code=204)
def forgot_password(
    data: ForgotPasswordInput, request: Request, tasks: BackgroundTasks, db: DbSession
) -> None:
    """Envoie un lien de réinitialisation. Réponse identique que le compte existe ou non."""
    ip = client_ip(request)
    if count_recent(db, PASSWORD_RESET_REQUESTED, RESET_WINDOW, ip_address=ip) >= MAX_RESETS_PER_IP:
        raise _too_many_attempts(RESET_WINDOW)

    already_asked = count_recent(
        db, PASSWORD_RESET_REQUESTED, RESET_WINDOW, ip_address=ip, email=data.email
    )
    log_action(db, PASSWORD_RESET_REQUESTED, ip_address=ip, data={"email": data.email})

    user = _find_by_email(db, data.email)
    if (
        user is not None
        and user.status is AccountStatus.ACTIVE
        and not is_blocked(user)
        and already_asked < MAX_RESETS_PER_ACCOUNT
    ):
        token = issue_token(db, user, TokenPurpose.PASSWORD_RESET)
        tasks.add_task(send_password_reset_mail, user.email, token)
    db.commit()


def _find_reset(db: Session, token: str) -> tuple[UserToken, User]:
    found = find_token(db, token, TokenPurpose.PASSWORD_RESET)
    if found is None or found[1].status is not AccountStatus.ACTIVE or is_blocked(found[1]):
        raise _link_expired()
    return found


@router.post("/password/check", status_code=204)
def check_reset_link(data: TokenInput, db: DbSession) -> None:
    """Le lien de réinitialisation est-il encore valable ?"""
    _find_reset(db, data.token)


@router.post("/password/reset", status_code=204)
def reset_password(
    data: ResetPasswordInput, request: Request, tasks: BackgroundTasks, db: DbSession
) -> None:
    """Change le mot de passe depuis le lien reçu et déconnecte le compte partout."""
    user_token, user = _find_reset(db, data.token)
    if problem := password_problem(data.password, user.email):
        raise field_error("password", problem)

    user_token.used_at = datetime.now(UTC)
    user.password_hash = hash_password(data.password)
    close_user_sessions(db, user.id)
    log_action(db, "auth.password_reset", actor=user, ip_address=client_ip(request))
    tasks.add_task(send_password_changed_mail, user.email)
    db.commit()


@router.put("/password", status_code=204)
def change_password(
    data: ChangePasswordInput,
    request: Request,
    tasks: BackgroundTasks,
    current: Current,
    db: DbSession,
) -> None:
    """Change le mot de passe depuis le profil ; les autres appareils sont déconnectés."""
    user, ip = current.user, client_ip(request)
    failures = count_recent(db, LOGIN_FAILED, LOGIN_WINDOW, ip_address=ip, email=user.email)
    if failures >= MAX_FAILURES_PER_ACCOUNT:
        raise _too_many_attempts(LOGIN_WINDOW)
    if not verify_password(data.current_password, user.password_hash or ""):
        log_action(db, LOGIN_FAILED, actor=user, ip_address=ip, data={"email": user.email})
        db.commit()
        raise field_error("currentPassword", "Le mot de passe actuel est incorrect.")
    if problem := password_problem(data.new_password, user.email):
        raise field_error("newPassword", problem)

    user.password_hash = hash_password(data.new_password)
    close_user_sessions(db, user.id, except_id=current.session.id)
    log_action(db, "auth.password_changed", actor=user, ip_address=ip)
    tasks.add_task(send_password_changed_mail, user.email)
    db.commit()
