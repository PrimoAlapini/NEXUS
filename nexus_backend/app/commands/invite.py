"""(R)envoie le lien d'activation d'un compte invité : `python -m app.commands.invite <e-mail>`.

Sert en attendant les écrans d'invitation (lots 2 et 4). Sans SMTP, le lien s'affiche ici.
"""

import sys

from sqlalchemy import select

from app.core.database import SessionLocal
from app.core.mail import send_activation_mail
from app.models import User
from app.models.credentials import issue_token
from app.models.enums import AccountStatus, TokenPurpose


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit("Usage : python -m app.commands.invite <e-mail>")

    with SessionLocal() as db, db.begin():
        user = db.scalars(
            select(User).where(User.email == sys.argv[1], User.deleted_at.is_(None))
        ).one_or_none()
        if user is None or user.status is not AccountStatus.INVITED:
            sys.exit("Aucun compte en attente d'activation pour cette adresse.")
        token = issue_token(db, user, TokenPurpose.ACTIVATION)
        email = user.email
        organisation = user.organisation.name if user.organisation else None

    send_activation_mail(email, organisation, token)


if __name__ == "__main__":
    main()
