"""Sessions, liens à usage unique et règles du mot de passe.

La base ne contient que l'empreinte SHA-256 des jetons : une copie de la base ne permet
ni d'ouvrir une session, ni d'utiliser un lien.
"""

import hashlib
import secrets
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.models.enums import TokenPurpose
from app.models.user import User, UserSession, UserToken

SESSION_LIFETIME = timedelta(days=settings.session_days)
# Une session active n'est réécrite en base qu'une fois par heure, pas à chaque requête.
SESSION_RENEWAL_INTERVAL = timedelta(hours=1)

TOKEN_LIFETIMES = {
    TokenPurpose.ACTIVATION: timedelta(days=7),
    TokenPurpose.PASSWORD_RESET: timedelta(minutes=60),
}

PASSWORD_MIN_LENGTH = 10
PASSWORD_MAX_LENGTH = 128


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


# ── Mot de passe ──


def password_problem(password: str, email: str) -> str | None:
    """Première règle non respectée, ou None. Mêmes règles que `features/auth/schemas.ts`."""
    if len(password) < PASSWORD_MIN_LENGTH:
        return f"Le mot de passe doit contenir au moins {PASSWORD_MIN_LENGTH} caractères."
    if not any(c.isalpha() for c in password) or not any(c.isdecimal() for c in password):
        return "Le mot de passe doit contenir des lettres et au moins un chiffre."
    login = email.split("@")[0].lower()
    if len(login) >= 3 and login in password.lower():
        return "Le mot de passe ne doit pas ressembler à votre adresse e-mail."
    return None


# ── Sessions ──


def new_csrf_token() -> str:
    return secrets.token_hex(32)


def open_session(
    db: Session, user: User, ip_address: str | None, user_agent: str | None
) -> tuple[str, UserSession]:
    """Crée la session et renvoie le jeton à mettre dans le cookie (il n'est pas stocké)."""
    token = secrets.token_urlsafe(32)
    session = UserSession(
        id=_hash(token),
        user_id=user.id,
        csrf_token=new_csrf_token(),
        ip_address=ip_address,
        user_agent=user_agent[:255] if user_agent else None,
        expires_at=datetime.now(UTC) + SESSION_LIFETIME,
    )
    db.add(session)
    db.flush()
    return token, session


def find_session(db: Session, token: str) -> tuple[UserSession, User] | None:
    """Session encore valable et son compte. Ne vérifie pas si le compte est bloqué."""
    row = db.execute(
        select(UserSession, User)
        .join(User, User.id == UserSession.user_id)
        .options(joinedload(User.organisation))
        .where(UserSession.id == _hash(token), UserSession.expires_at > datetime.now(UTC))
    ).one_or_none()
    return (row[0], row[1]) if row else None


def renew_session(session: UserSession) -> bool:
    """Repousse l'expiration. Renvoie True si la session a changé."""
    expires_at = datetime.now(UTC) + SESSION_LIFETIME
    if expires_at - session.expires_at < SESSION_RENEWAL_INTERVAL:
        return False
    session.expires_at = expires_at
    return True


def close_session(db: Session, token: str) -> None:
    db.execute(delete(UserSession).where(UserSession.id == _hash(token)))


def close_user_sessions(db: Session, user_id: int, except_id: str | None = None) -> None:
    """Déconnecte le compte partout, sauf éventuellement de la session en cours."""
    statement = delete(UserSession).where(UserSession.user_id == user_id)
    if except_id is not None:
        statement = statement.where(UserSession.id != except_id)
    db.execute(statement)


# ── Liens à usage unique ──


def issue_token(db: Session, user: User, purpose: TokenPurpose) -> str:
    """Crée un lien ; les précédents liens non utilisés du même type ne fonctionnent plus."""
    db.execute(
        delete(UserToken).where(
            UserToken.user_id == user.id,
            UserToken.purpose == purpose,
            UserToken.used_at.is_(None),
        )
    )
    token = secrets.token_urlsafe(32)
    db.add(
        UserToken(
            user_id=user.id,
            purpose=purpose,
            token_hash=_hash(token),
            expires_at=datetime.now(UTC) + TOKEN_LIFETIMES[purpose],
        )
    )
    db.flush()
    return token


def find_token(db: Session, token: str, purpose: TokenPurpose) -> tuple[UserToken, User] | None:
    """Lien encore utilisable et son compte.

    La ligne est verrouillée jusqu'à la fin de la transaction : le même lien envoyé deux fois
    en même temps ne sert qu'une fois.
    """
    user_token = db.scalars(
        select(UserToken)
        .where(
            UserToken.token_hash == _hash(token),
            UserToken.purpose == purpose,
            UserToken.used_at.is_(None),
            UserToken.expires_at > datetime.now(UTC),
        )
        .with_for_update()
    ).one_or_none()
    if user_token is None:
        return None
    user = db.get(User, user_token.user_id)
    return (user_token, user) if user else None
