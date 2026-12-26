"""Lot 3 : configuration de l'organisation par son SG et onboarding."""

import io
import zipfile
from urllib.parse import quote

import pytest
from sqlalchemy import select

from app.core.storage import cloudinary_signature
from app.models import AuditLog, Commission, Document, Mandate, Organisation, StoredFile, User
from app.models.enums import DocumentType
from app.models.templates import docx_problem
from tests.conftest import DOMAIN
from tests.test_auth import activation, link_token, messages, user

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
IDENTITY = {
    "name": " JCI Cotonou Étoile ",
    "currency": "xof",
    "commissionLabel": "Commission",
    "commissionHeadLabel": "Officier",
    "validatorLabel": "Secrétariat général",
}


def docx(body: str = "<w:p><w:r><w:t>{{cor</w:t></w:r><w:r><w:t>ps}}</w:t></w:r></w:p>") -> bytes:
    """Un .docx minimal ; par défaut, la balise est coupée en deux morceaux comme le fait Word."""
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("[Content_Types].xml", "<Types/>")
        archive.writestr("word/document.xml", f"<w:document><w:body>{body}</w:body></w:document>")
    return buffer.getvalue()


def send_file(client, url, content, name="fichier", method="POST"):
    return client.request(method, url, content=content, headers={"X-File-Name": quote(name)})


@pytest.fixture
def sg(new_client):
    client = new_client()
    assert client.login("camille").status_code == 200
    return client


@pytest.fixture
def mandate_2026(db):
    return db.scalars(select(Mandate).where(Mandate.is_active)).one()


# ── Droits ──


def test_reserved_to_the_secretariat(new_client, mandate_2026):
    writes = [
        ("PUT", "/api/organisation"),
        ("PUT", "/api/organisation/logo"),
        ("DELETE", "/api/organisation/logo"),
        ("PUT", "/api/organisation/meeting-types"),
        ("GET", "/api/onboarding"),
        ("POST", "/api/onboarding/complete"),
        ("POST", "/api/members/invitations"),
        ("POST", "/api/mandates"),
        ("PUT", f"/api/mandates/{mandate_2026.id}"),
        ("POST", f"/api/mandates/{mandate_2026.id}/activate"),
        ("PUT", f"/api/mandates/{mandate_2026.id}/commissions"),
        ("GET", "/api/templates"),
        ("POST", "/api/templates"),
        ("POST", "/api/templates/files"),
    ]
    reads = [
        "/api/organisation",
        "/api/organisation/meeting-types",
        "/api/mandates",
        f"/api/mandates/{mandate_2026.id}/commissions",
    ]
    anonymous = new_client()
    assert {anonymous.request(*call).status_code for call in writes} == {401}
    member = new_client()
    member.login("maya")
    assert {member.request(*call).status_code for call in writes} == {403}
    assert {member.get(url).status_code for url in reads} == {200}
    admin = new_client()
    admin.login("nora@nexus.test")  # le Super Admin n'a pas d'organisation
    assert {admin.get(url).status_code for url in reads} == {403}


def test_other_organisation_is_invisible(sg, new_client, db, mails):
    """Le mandat d'une autre organisation est « introuvable », même pour un SG."""
    admin = new_client()
    admin.login("nora@nexus.test")
    admin.post("/api/admin/organisations", json={"name": "Autre", "code": "AUTRE", "sgEmail": "sg@autre.test"})
    other = new_client()
    other.post("/api/auth/activation", json=activation(link_token(mails[0][2])))
    created = other.post("/api/mandates", json={"name": "2027", "startDate": "2027-01-01", "endDate": "2027-12-31"}).json()
    for method, suffix in [("GET", "/commissions"), ("PUT", "/commissions"), ("POST", "/activate"), ("PUT", "")]:
        body = {"commissions": []} if suffix == "/commissions" else {"name": "X", "startDate": "2027-01-01", "endDate": "2027-12-31"}
        response = sg.request(method, f"/api/mandates/{created['id']}{suffix}", json=body)
        assert response.status_code == 404, (method, suffix)
    assert [m["name"] for m in sg.get("/api/mandates").json()] == ["2026", "2025"]


# ── Identité et logo ──


def test_identity(sg, new_client):
    organisation = sg.get("/api/organisation").json()
    assert organisation["code"] == "JCICE" and organisation["currency"] == "XOF"
    assert organisation["logoUrl"] is None and organisation["onboardingCompleted"] is True

    response = sg.put("/api/organisation", json=IDENTITY | {"code": "PIRATE"})
    assert response.status_code == 200
    assert response.json()["name"] == "JCI Cotonou Étoile"
    assert response.json()["currency"] == "XOF" and response.json()["code"] == "JCICE"
    assert response.json()["commissionHeadLabel"] == "Officier"
    assert sg.get("/api/auth/me").json()["organisation"]["name"] == "JCI Cotonou Étoile"

    bad = sg.put("/api/organisation", json=IDENTITY | {"currency": "FCFA", "validatorLabel": " "})
    assert set(messages(bad)) == {"currency", "validatorLabel"}


def test_logo(sg, new_client, db):
    assert sg.get("/api/organisation/logo").status_code == 404
    response = send_file(sg, "/api/organisation/logo", PNG, "logo étoile.png", "PUT")
    assert response.status_code == 200
    url = response.json()["logoUrl"]
    assert url.startswith("/api/organisation/logo?v=")

    member = new_client()
    member.login("maya")
    image = member.get(url)
    assert image.status_code == 200 and image.content == PNG
    assert image.headers["content-type"] == "image/png"
    stored = db.scalars(select(StoredFile)).one()
    assert stored.original_filename == "logo étoile.png" and stored.provider == "local"
    assert len(stored.sha256) == 64

    assert sg.delete("/api/organisation/logo").json()["logoUrl"] is None
    assert member.get(url).status_code == 404


@pytest.mark.parametrize(
    ("content", "status"),
    [
        (b"<svg onload=alert(1)>", 422),  # le type annoncé ne suffit pas
        (b"GIF89a" + b"\x00" * 10, 422),
        (b"", 422),
        (b"\x89PNG\r\n\x1a\n" + b"\x00" * 600 * 1024, 413),
    ],
)
def test_logo_refused(sg, content, status):
    response = sg.put("/api/organisation/logo", content=content, headers={"Content-Type": "image/png"})
    assert response.status_code == status


# ── Types de réunion ──


def test_meeting_types(sg):
    names = sg.get("/api/organisation/meeting-types").json()["names"]
    assert names == ["Assemblée des membres", "Conseil de coordination"]
    response = sg.put("/api/organisation/meeting-types", json={"names": [" Bureau ", "AG", "bureau"]})
    assert response.json()["names"] == ["Bureau", "AG"]
    assert sg.put("/api/organisation/meeting-types", json={"names": []}).json()["names"] == []
    assert sg.put("/api/organisation/meeting-types", json={"names": ["x"] * 31}).status_code == 422


# ── Mandats ──


def test_mandates(sg, new_client):
    mandates = sg.get("/api/mandates").json()
    assert [(m["name"], m["isActive"], m["commissionCount"]) for m in mandates] == [
        ("2026", True, 9),
        ("2025", False, 0),
    ]
    created = sg.post("/api/mandates", json={"name": "2027", "startDate": "2027-01-01", "endDate": "2027-12-31"})
    assert created.status_code == 201
    new = created.json()
    assert new["isActive"] is False and new["code"] == "2027"  # déjà un mandat actif

    member = new_client()
    member.login("yanis")
    assert "unit_head" in member.get("/api/auth/me").json()["roles"]
    assert sg.post(f"/api/mandates/{new['id']}/activate").json()["isActive"] is True
    # Les rôles suivent le mandat actif : 2027 n'a pas encore d'officiers.
    me = member.get("/api/auth/me").json()
    assert me["mandate"]["name"] == "2027" and "unit_head" not in me["roles"]
    assert [m["isActive"] for m in sg.get("/api/mandates").json()] == [True, False, False]


@pytest.mark.parametrize(
    ("body", "field", "message"),
    [
        ({"name": "2026"}, "name", "Un mandat porte déjà ce nom."),
        ({"name": "20-26"}, "name", "même référence que le mandat « 2026 »"),
        ({"name": "--"}, "name", "au moins une lettre ou un chiffre"),
        ({"endDate": "2027-01-01"}, "endDate", "après la date de début"),
        ({"startDate": "2027-02-30"}, "startDate", "Date invalide"),
    ],
)
def test_mandate_refused(sg, body, field, message):
    response = sg.post("/api/mandates", json={"name": "2027", "startDate": "2027-01-01", "endDate": "2027-12-31"} | body)
    assert response.status_code == 422 and message in messages(response)[field]


def test_rename_mandate(sg, db, mandate_2026):
    url = f"/api/mandates/{mandate_2026.id}"
    body = {"name": "Mandat 2026", "startDate": "2026-01-01", "endDate": "2026-12-31"}
    assert sg.put(url, json=body).json()["code"] == "MANDAT2026"
    db.add(
        Document(
            organisation_id=mandate_2026.organisation_id,
            mandate_id=mandate_2026.id,
            author_id=user(db, "lina").id,
            document_type=DocumentType.DPJ,
            title="Signé",
            reference="JCICE-DPJ-MANDAT2026-2026-001",
        )
    )
    db.commit()
    # Les dates peuvent encore changer, le code de référence non.
    assert sg.put(url, json=body | {"endDate": "2026-12-30"}).status_code == 200
    refused = sg.put(url, json=body | {"name": "2026"})
    assert refused.status_code == 422 and "documents signés" in messages(refused)["name"]


# ── Commissions ──


def test_save_commissions(sg, db, mandate_2026):
    url = f"/api/mandates/{mandate_2026.id}/commissions"
    current = sg.get(url).json()
    assert len(current) == 9
    first, second = current[0], current[1]
    officer = db.get(Commission, second["id"]).officer_id

    # Échange de deux noms, une suppression, un ajout, un nouvel ordre.
    wanted = [
        {"id": second["id"], "name": first["name"]},
        {"id": first["id"], "name": second["name"]},
        {"name": "  Jeunesse active  "},
        *({"id": c["id"], "name": c["name"]} for c in current[3:]),
    ]
    response = sg.put(url, json={"commissions": wanted})
    assert response.status_code == 200, response.text
    saved = response.json()
    assert [c["name"] for c in saved][:3] == [first["name"], second["name"], "Jeunesse active"]
    assert saved[0]["id"] == second["id"] and len(saved) == 9
    assert db.get(Commission, second["id"]).officer_id == officer  # l'officier reste
    assert db.get(Commission, current[2]["id"]) is None


def test_commissions_refused(sg, db, mandate_2026):
    url = f"/api/mandates/{mandate_2026.id}/commissions"
    current = sg.get(url).json()
    duplicate = sg.put(url, json={"commissions": [{"name": "Finances"}, {"name": "FINANCES "}]})
    assert duplicate.status_code == 422
    assert duplicate.json()["detail"][0]["loc"] == ["body", "commissions", 1, "name"]
    assert sg.put(url, json={"commissions": [{"name": " "}]}).status_code == 422
    assert sg.put(url, json={"commissions": [{"id": 999999, "name": "X"}]}).status_code == 422

    # Décision D4 : une commission qui a des documents ne se supprime pas.
    db.add(
        Document(
            organisation_id=mandate_2026.organisation_id,
            mandate_id=mandate_2026.id,
            author_id=user(db, "yanis").id,
            document_type=DocumentType.RMC,
            title="Rapport",
            commission_id=current[0]["id"],
            period_month="2026-11-01",
        )
    )
    db.commit()
    response = sg.put(url, json={"commissions": current[1:]})
    assert response.status_code == 409 and response.json()["code"] == "commission_in_use"
    assert current[0]["name"] in response.json()["detail"]
    assert len(sg.get(url).json()) == 9  # rien n'a changé


def test_copy_commissions_to_a_new_mandate(sg, mandate_2026):
    """La recopie se fait côté écran : on relit la liste d'un mandat, puis on l'enregistre ailleurs."""
    source = sg.get(f"/api/mandates/{mandate_2026.id}/commissions").json()
    new = sg.post("/api/mandates", json={"name": "2027", "startDate": "2027-01-01", "endDate": "2027-12-31"}).json()
    copied = sg.put(f"/api/mandates/{new['id']}/commissions", json={"commissions": [{"name": c["name"]} for c in source]}).json()
    assert [c["name"] for c in copied] == [c["name"] for c in source]
    assert {c["id"] for c in copied}.isdisjoint({c["id"] for c in source})


# ── Modèles Word ──


def test_docx_check():
    assert docx_problem(docx()) is None
    assert "introuvable" in docx_problem(docx("<w:p><w:t>{{titre}}</w:t></w:p>"))
    assert "Word" in docx_problem(b"PK\x03\x04 pas une archive")
    assert "Word" in docx_problem(b"%PDF-1.7")


def test_templates(sg, db):
    slots = sg.get("/api/templates").json()
    assert [(s["documentType"], s["active"]) for s in slots] == [(t.value, None) for t in DocumentType]

    upload = send_file(sg, "/api/templates/files", docx(), "Fiche projet.docx")
    assert upload.status_code == 201 and upload.json()["fileName"] == "Fiche projet.docx"
    file_id = upload.json()["fileId"]

    # Sans questions : les questions par défaut du type (décision D5).
    first = sg.post("/api/templates", json={"documentType": "DPJ", "title": "Fiche projet", "fileId": file_id}).json()
    assert first["version"] == 1 and first["fileName"] == "Fiche projet.docx"
    assert [q["key"] for q in first["questions"]][:2] == ["idee", "public"]

    # Nouvelle version sans fichier : même fichier, nouvelles questions.
    question = {"section": "Résumé", "key": "resume", "label": "En une phrase ?", "answerType": "short", "required": True}
    second = sg.post("/api/templates", json={"documentType": "DPJ", "title": "Fiche projet v2", "questions": [question]}).json()
    assert second["version"] == 2 and second["fileName"] == "Fiche projet.docx"
    assert second["questions"] == [question]

    # Sans questions : celles de la version active sont reprises.
    third = sg.post("/api/templates", json={"documentType": "DPJ", "title": "v3", "fileId": file_id}).json()
    assert third["questions"] == [question]

    active = {s["documentType"]: s["active"] for s in sg.get("/api/templates").json()}
    assert active["DPJ"]["version"] == 3 and active["RMC"] is None
    assert sg.get(f"/api/templates/{first['id']}").json()["version"] == 1  # l'historique reste

    proxy = sg.post("/api/templates", json={"documentType": "PRO", "title": "Procuration", "fileId": file_id}).json()
    assert proxy["questions"] == []


def test_templates_refused(sg, db, new_client, mails):
    assert send_file(sg, "/api/templates/files", b"%PDF-1.7").json()["code"] == "template_invalid"
    no_tag = send_file(sg, "/api/templates/files", docx("<w:p/>"))
    assert no_tag.status_code == 422 and "{{corps}}" in no_tag.json()["detail"]
    too_big = sg.post("/api/templates/files", content=b"x" * (10 * 1024 * 1024 + 1))
    assert too_big.status_code == 413

    no_file = sg.post("/api/templates", json={"documentType": "RMC", "title": "Rapport"})
    assert no_file.status_code == 422 and list(messages(no_file)) == ["fileId"]

    file_id = send_file(sg, "/api/templates/files", docx()).json()["fileId"]
    base = {"documentType": "RMC", "title": "Rapport", "fileId": file_id}
    question = {"section": "S", "key": "cle", "label": "Q ?", "answerType": "long"}
    cases = [
        ({"questions": []}, "questions"),
        ({"questions": [question, question]}, "key"),
        ({"questions": [question | {"key": "Clé avec espace"}]}, "key"),
        ({"questions": [question | {"answerType": "fichier"}]}, "answerType"),
        ({"documentType": "PRO", "questions": [question]}, "questions"),
    ]
    for change, field in cases:
        response = sg.post("/api/templates", json=base | change)
        assert response.status_code == 422 and field in messages(response), change

    # Le fichier d'une autre organisation est introuvable.
    admin = new_client()
    admin.login("nora@nexus.test")
    admin.post("/api/admin/organisations", json={"name": "Autre", "code": "AUTRE", "sgEmail": "sg@autre.test"})
    other = new_client()
    other.post("/api/auth/activation", json=activation(link_token(mails[0][2])))
    stolen = other.post("/api/templates", json=base)
    assert stolen.status_code == 422 and list(messages(stolen)) == ["fileId"]


def test_cloudinary_signature():
    """Exemple de la documentation Cloudinary (« Generating authentication signatures »)."""
    params = {"eager": "w_400,h_300,c_pad|w_260,h_200,c_crop", "public_id": "sample_image", "timestamp": "1315060510"}
    assert cloudinary_signature(params, "abcd") == "bfd09f95f331f558cbd1320e67aa8d488770583e"


# ── Onboarding ──


def test_onboarding_of_a_new_organisation(new_client, db, mails):
    """Critère de fin du lot : un nouveau SG configure son espace et retrouve ses données."""
    admin = new_client()
    admin.login("nora@nexus.test")
    admin.post("/api/admin/organisations", json={"name": "Maison des Associations", "code": "MDA", "sgEmail": "sg@mda.test"})
    sg = new_client()
    sg.post("/api/auth/activation", json=activation(link_token(mails[0][2])))

    state = sg.get("/api/onboarding").json()
    assert state == {"completed": False, "step": "identite", "hasActiveMandate": False, "commissions": 0, "templates": 0, "members": 0}
    refused = sg.post("/api/onboarding/complete")
    assert refused.status_code == 409 and refused.json()["code"] == "onboarding_incomplete"

    sg.put("/api/organisation", json=IDENTITY | {"name": "Maison des Associations"})
    mandate = sg.post("/api/mandates", json={"name": "2026-2027", "startDate": "2026-09-01", "endDate": "2027-08-31"}).json()
    assert mandate["isActive"] is True and mandate["code"] == "20262027"  # premier mandat : actif
    assert sg.get("/api/onboarding").json()["step"] == "commissions"

    sg.put(f"/api/mandates/{mandate['id']}/commissions", json={"commissions": [{"name": "Finances"}, {"name": "Culture"}]})
    file_id = send_file(sg, "/api/templates/files", docx()).json()["fileId"]
    sg.post("/api/templates", json={"documentType": "RMC", "title": "Rapport mensuel", "fileId": file_id})

    invited = sg.post("/api/members/invitations", json={"emails": ["Ana@MDA.test", "bob@mda.test"]})
    assert invited.status_code == 201 and invited.json()["invited"] == ["ana@mda.test", "bob@mda.test"]
    assert [to for to, _, _ in mails[1:]] == ["ana@mda.test", "bob@mda.test"]

    done = sg.post("/api/onboarding/complete").json()
    assert done == {"completed": True, "step": "modeles", "hasActiveMandate": True, "commissions": 2, "templates": 1, "members": 2}
    assert sg.post("/api/onboarding/complete").status_code == 200  # répétable

    # Après déconnexion, tout est retrouvé.
    sg.post("/api/auth/logout")
    sg.get("/api/auth/csrf")
    me = sg.login("sg@mda.test", "Harmattan2027").json()
    assert me["organisation"]["onboardingCompleted"] is True and me["mandate"]["name"] == "2026-2027"
    assert [c["name"] for c in sg.get(f"/api/mandates/{mandate['id']}/commissions").json()] == ["Finances", "Culture"]
    assert sg.get("/api/organisation").json()["currency"] == "XOF"

    # L'invitée rejoint bien cette organisation.
    member = new_client()
    member.post("/api/auth/activation", json=activation(link_token(mails[1][2]), password="Harmattan2028"))
    assert member.get("/api/auth/me").json()["organisation"]["code"] == "MDA"
    mda = next(o for o in admin.get("/api/admin/organisations").json() if o["code"] == "MDA")
    assert mda["members"] == 2


def test_invitations_refused(sg, db, mails):
    response = sg.post("/api/members/invitations", json={"emails": ["neuf@jci.test", f"MAYA@{DOMAIN}"]})
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "emails", 1]
    assert "existe déjà" in response.json()["detail"][0]["msg"]
    duplicate = sg.post("/api/members/invitations", json={"emails": ["a@b.fr", "A@b.fr"]})
    assert duplicate.json()["detail"][0]["loc"] == ["body", "emails", 1]
    assert sg.post("/api/members/invitations", json={"emails": []}).status_code == 422
    assert mails == []  # tout ou rien
    assert db.scalars(select(User).where(User.email == "neuf@jci.test")).first() is None


def test_journal(sg, db, mandate_2026):
    sg.put("/api/organisation", json=IDENTITY)
    sg.put("/api/organisation/meeting-types", json={"names": ["AG"]})
    sg.post("/api/mandates", json={"name": "2027", "startDate": "2027-01-01", "endDate": "2027-12-31"})
    organisation = db.scalars(select(Organisation)).one()
    actions = db.scalars(
        select(AuditLog.action).where(AuditLog.organisation_id == organisation.id, AuditLog.action != "auth.login")
    ).all()
    assert actions == ["organisation.identity_updated", "organisation.meeting_types_updated", "mandate.created"]
