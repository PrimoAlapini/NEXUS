"""Envoi des e-mails : SMTP si SMTP_HOST est renseigné, sinon affichage dans la console (local).

Les contrôleurs appellent ces fonctions en tâche de fond (`BackgroundTasks`) : la réponse part
sans attendre l'envoi, et sa durée ne révèle pas si un compte existe.
"""

import logging
import smtplib
import sys
from email.message import EmailMessage

from app.core.config import settings

logger = logging.getLogger("nexus.mail")


def _print_to_console(to: str, subject: str, body: str) -> None:
    text = f"\n===== E-MAIL (console) =====\nÀ : {to}\nObjet : {subject}\n\n{body}\n===== FIN =====\n"
    # La console Windows n'accepte pas tous les caractères : on remplace au lieu d'échouer.
    encoding = sys.stdout.encoding or "utf-8"
    print(text.encode(encoding, errors="replace").decode(encoding), flush=True)


def send_mail(to: str, subject: str, body: str) -> None:
    if not settings.smtp_host:
        if settings.is_production:
            # Les messages contiennent des liens secrets : jamais dans les journaux de production.
            logger.error("E-mail non envoyé : SMTP_HOST n'est pas configuré.")
            return
        _print_to_console(to, subject, body)
        return

    message = EmailMessage()
    message["From"] = settings.mail_from
    message["To"] = to
    message["Subject"] = subject
    message.set_content(body)
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as smtp:
            if settings.smtp_starttls:
                smtp.starttls()
            if settings.smtp_user:
                smtp.login(settings.smtp_user, settings.smtp_password)
            smtp.send_message(message)
    except (OSError, smtplib.SMTPException):
        logger.exception("Échec de l'envoi d'un e-mail.")


def send_activation_mail(to: str, organisation: str | None, token: str) -> None:
    space = f"l'espace {organisation}" if organisation else "l'administration de la plateforme"
    send_mail(
        to,
        "Activez votre compte NEXUS",
        f"Bonjour,\n\nVous êtes invité(e) à rejoindre {space} sur NEXUS.\n"
        f"Choisissez votre mot de passe pour activer votre compte :\n\n"
        f"{settings.frontend_url}/activation?jeton={token}\n\n"
        "Ce lien est personnel, utilisable une seule fois et valable 7 jours.",
    )


def send_password_reset_mail(to: str, token: str) -> None:
    send_mail(
        to,
        "Réinitialisez votre mot de passe NEXUS",
        "Bonjour,\n\nPour choisir un nouveau mot de passe, ouvrez ce lien :\n\n"
        f"{settings.frontend_url}/reinitialisation?jeton={token}\n\n"
        "Il est utilisable une seule fois et valable 60 minutes.\n"
        "Si vous n'avez rien demandé, ignorez ce message : votre mot de passe ne change pas.",
    )


def send_password_changed_mail(to: str) -> None:
    send_mail(
        to,
        "Votre mot de passe NEXUS a été modifié",
        "Bonjour,\n\nLe mot de passe de votre compte NEXUS vient d'être modifié.\n"
        "Si ce n'est pas vous, choisissez-en un nouveau sans attendre :\n\n"
        f"{settings.frontend_url}/mot-de-passe-oublie",
    )
