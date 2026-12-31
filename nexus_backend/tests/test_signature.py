"""Lot 6 : signature, validation par le SG, versions et archives."""

import base64
import hashlib
import html
import io
import os
import re
import struct
import zipfile
import zlib
from pathlib import Path

import pytest
from sqlalchemy import func, select

from app.core import storage
from app.core.errors import ApiException
from app.models import AuditLog, Document, ReferenceCounter, Review, Signature, StoredFile
from app.models.mandate import ProjectLeadAssignment
from app.models.word import Section, SignaturePart, WordContent, WordError, png_size, render
from tests.test_auth import messages, user
from tests.test_configuration import docx
from tests.test_documents import (  # noqa: F401
    DPJ_ANSWERS,
    RMC_ANSWERS,
    answer,
    commission_id,
    lina,
    new_dpj,
    sg,
    templates,
    yanis,
)


def png(width: int = 60, height: int = 20) -> bytes:
    """Une vraie image PNG (un trait noir sur fond transparent)."""
    rows = b"".join(b"\x00" + bytes([0, 0, 0, 255 if y == height // 2 else 0]) * width for y in range(height))

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    header = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")


def sign_body(message: str | None = None, consent: bool = True, image: bytes | None = None) -> dict:
    encoded = base64.b64encode(image if image is not None else png()).decode()
    return {"image": f"data:image/png;base64,{encoded}", "consent": consent, "message": message}


def ready_dpj(client, title="Jardins ouverts") -> dict:
    document = new_dpj(client, title)
    base = f"/api/documents/{document['id']}"
    answer(client, document["id"], DPJ_ANSWERS)
    assert client.post(f"{base}/draft").status_code == 200
    assert client.post(f"{base}/validate").status_code == 200
    return document


def signed_dpj(client, title="Jardins ouverts", message=None) -> dict:
    document = ready_dpj(client, title)
    response = client.post(f"/api/documents/{document['id']}/sign", json=sign_body(message))
    assert response.status_code == 200, response.text
    return response.json()


def word_text(content: bytes) -> str:
    with zipfile.ZipFile(io.BytesIO(content)) as archive:
        xml = archive.read("word/document.xml").decode()
    return html.unescape(re.sub(r"<[^>]*>", "", xml))


@pytest.fixture
def maya(new_client):
    client = new_client()
    assert client.login("maya").status_code == 200
    return client


# ── Génération du Word ──


def content(**changes) -> WordContent:
    values = dict(
        title="Jardins & potagers", organisation="JCI Cotonou Etoile", mandate="2026", commission="Formation",
        version=2, sections=[Section("I. Présentation", "Un jardin.\nOuvert à tous."), Section("II. Budget", "250")],
        signature=SignaturePart(
            reference="JCICE-DPJ-2026-2026-001", code="ABCD-EFGH", date="28 décembre 2026",
            signer="Lina Moreau", role="Directeur de projet", image=png(),
        ),
    )
    return WordContent(**(values | changes))


def test_render_word():
    template = docx(
        "<w:p><w:r><w:rPr><w:i/></w:rPr><w:t>Projet : {{ti</w:t></w:r><w:r><w:t>tre}} (v{{version}})</w:t></w:r></w:p>"
        "<w:p><w:pPr><w:jc w:val=\"both\"/></w:pPr><w:r><w:t>{{cor</w:t></w:r><w:r><w:t>ps}}</w:t></w:r></w:p>"
        "<w:p><w:r><w:t>{{inconnue}}</w:t></w:r></w:p>"
    )
    output = render(template, content())
    text = word_text(output)
    assert "Projet : Jardins & potagers (v2)" in text
    assert "I. PrésentationUn jardin.Ouvert à tous.II. Budget250" in text
    assert "Signé par Lina Moreau, Directeur de projet, le 28 décembre 2026." in text
    assert "JCICE-DPJ-2026-2026-001" in text and "ABCD-EFGH" in text
    assert "{{corps}}" not in text and "{{inconnue}}" in text
    with zipfile.ZipFile(io.BytesIO(output)) as archive:
        xml = archive.read("word/document.xml").decode()
        assert "Jardins &amp; potagers" in xml  # texte échappé
        assert '<w:jc w:val="both"/>' in xml and "<w:b/>" in xml  # mise en forme gardée, titres en gras
        assert archive.read("word/media/nexus-signature.png") == png()
        assert "rIdNexusSignature" in archive.read("word/_rels/document.xml.rels").decode()
        assert 'Extension="png"' in archive.read("[Content_Types].xml").decode()


def test_render_signature_tag_and_headers():
    template = docx("<w:p><w:r><w:t>{{corps}}</w:t></w:r></w:p><w:p><w:r><w:t>Fait à Cotonou. {{signature}}</w:t></w:r></w:p>")
    buffer = io.BytesIO(template)
    with zipfile.ZipFile(buffer, "a") as archive:
        archive.writestr("word/header1.xml", "<w:hdr><w:p><w:r><w:t>Réf. {{reference}}</w:t></w:r></w:p></w:hdr>")
    template = buffer.getvalue()
    output = render(template, content())
    text = word_text(output)
    # Le bloc est placé à la balise, pas répété après le texte.
    assert text.count("Signé par") == 1
    assert text.index("250") < text.index("Fait à Cotonou.") < text.index("Signé par")
    with zipfile.ZipFile(io.BytesIO(output)) as archive:
        assert "Réf. JCICE-DPJ-2026-2026-001" in archive.read("word/header1.xml").decode()


def test_render_blocks_lists_and_tables():
    template = docx(
        "<w:p><w:r><w:t>Page de garde</w:t></w:r></w:p>"
        "<w:p><w:r><w:t>{{mem</w:t></w:r><w:r><w:t>bres}}</w:t></w:r></w:p>"
        "<w:p><w:r><w:t>{{corps}}</w:t></w:r></w:p>"
        "<w:p><w:r><w:t>{{beneficiaire_nom}} {{absent}}</w:t></w:r></w:p>"
    )
    members = {"columns": ["Nom", "Fonction"], "numeric": [False, False], "rows": [["KOFFI Aïcha", "Vice-présidente"]]}
    budget = {"columns": ["Poste", "Montant"], "numeric": [False, True], "rows": [["Bois", "150000"]]}
    output = render(template, content(
        sections=[
            Section("Membres de la commission", "", block="membres", tables=[members]),
            Section("I. Demandes", "Valider le budget\nRéserver la salle", style="list"),
            Section("II. Budget", "Le budget est de 150 000 FCFA.", block="budget", tables=[budget]),
        ],
        signature=None,
        extra={"beneficiaire_nom": "HOUNGUE"},
    ))
    text = word_text(output)
    # « membres » est placé à sa balise ; « budget » n'en a pas dans ce gabarit : il va dans {{corps}}.
    assert text.index("Page de garde") < text.index("Membres de la commission") < text.index("KOFFI Aïcha") < text.index("I. Demandes")
    assert "• Valider le budget• Réserver la salle" in text
    assert text.index("II. Budget") < text.index("Bois")
    assert "HOUNGUE {{absent}}" in text
    with zipfile.ZipFile(io.BytesIO(output)) as archive:
        xml = archive.read("word/document.xml").decode()
    assert xml.count("<w:tbl>") == 2 and "<w:tblHeader/>" in xml and '<w:jc w:val="right"/>' in xml


def test_render_refuses_bad_templates():
    with pytest.raises(WordError):
        render(b"pas un zip", content())
    with pytest.raises(WordError):
        render(docx("<w:p><w:r><w:t>sans balise</w:t></w:r></w:p>"), content())
    assert png_size(png(30, 10)) == (30, 10) and png_size(b"GIF89a") is None


# ── Signature ──


def test_sign(lina, sg, templates, db, mails):
    document = ready_dpj(lina)
    response = lina.post(f"/api/documents/{document['id']}/sign", json=sign_body("Budget complété."))
    assert response.status_code == 200, response.text
    signed = response.json()
    assert signed["status"] == "submitted" and signed["reference"] == "JCICE-DPJ-2026-2026-001"
    receipt = signed["signature"]
    assert receipt["signerName"] == "Lina Moreau" and receipt["signerRole"] == "Directeur de projet"
    assert re.fullmatch(r"[A-Z2-9]{4}-[A-Z2-9]{4}", receipt["verificationCode"])
    assert receipt["message"] == "Budget complété." and receipt["reference"] == signed["reference"]
    assert signed["versions"][0]["verificationCode"] == receipt["verificationCode"]
    assert signed["canDelete"] is False and signed["canCreateVersion"] is False

    # Le Word signé : empreinte identique à celle du reçu, texte et code dedans.
    word = lina.get(f"/api/documents/{document['id']}/versions/1/file")
    assert word.status_code == 200
    assert word.headers["content-disposition"] == 'attachment; filename="JCICE-DPJ-2026-2026-001-v1.docx"'
    assert hashlib.sha256(word.content).hexdigest() == receipt["sha256"]
    assert receipt["verificationCode"] in word_text(word.content) and "Texte de resume." in word_text(word.content)
    image = lina.get(f"/api/documents/{document['id']}/versions/1/signature")
    assert image.status_code == 200 and image.content == png()

    # Fichiers protégés, journal, e-mail au SG.
    stored = db.scalars(select(StoredFile).where(StoredFile.original_filename.like("JCICE-%"))).one()
    assert stored.delivery_type == "authenticated" and stored.sha256 == receipt["sha256"]
    log = db.scalars(select(AuditLog).where(AuditLog.action == "document.signed")).one()
    assert log.data["code"] == receipt["verificationCode"] and log.target_id == document["id"]
    assert [(to, subject) for to, subject, _ in mails] == [
        ("camille@jci-cotonou-etoile.test", "Document à valider : Jardins ouverts")
    ]
    # Plus rien ne change sur cette version.
    for method, url in [("POST", "sign"), ("POST", "reopen"), ("POST", "draft"), ("DELETE", "")]:
        refused = lina.request(method, f"/api/documents/{document['id']}/{url}".rstrip("/"), json=sign_body())
        assert refused.status_code == 409, url


def test_sign_refusals(lina, sg, templates, maya):
    document = new_dpj(lina)
    base = f"/api/documents/{document['id']}"
    not_ready = lina.post(f"{base}/sign", json=sign_body())
    assert (not_ready.status_code, not_ready.json()["code"]) == (409, "document_not_ready")

    ready = ready_dpj(lina, "Autre")
    url = f"/api/documents/{ready['id']}/sign"
    assert messages(lina.post(url, json=sign_body(consent=False))) == {
        "consent": "Cochez la case pour confirmer votre signature."
    }
    assert messages(lina.post(url, json=sign_body(image=b"GIF89a..."))) == {"image": "Le tracé doit être une image PNG."}
    assert messages(lina.post(url, json={"image": "%%%", "consent": True})) == {"image": "Le tracé doit être une image PNG."}
    assert lina.post(url, json={"consent": True}).status_code == 422
    # Le document d'un autre membre est introuvable, même pour le SG.
    assert sg.post(url, json=sign_body()).status_code == 404
    assert maya.get(f"/api/documents/{ready['id']}").status_code == 404
    assert lina.get(f"{base}/versions/1/file").status_code == 404  # pas encore signé


def test_signing_needs_the_role(lina, templates, db):
    document = ready_dpj(lina)
    db.execute(ProjectLeadAssignment.__table__.delete().where(ProjectLeadAssignment.user_id == user(db, "lina").id))
    db.commit()
    refused = lina.post(f"/api/documents/{document['id']}/sign", json=sign_body())
    assert (refused.status_code, refused.json()["code"]) == (403, "forbidden")


def test_monthly_report_role(yanis, templates, db):
    communication = commission_id(db, "Communication et Marketing")
    document = yanis.post("/api/documents", json={"type": "RMC", "commissionId": communication, "periodMonth": "2026-11"}).json()
    base = f"/api/documents/{document['id']}"
    answer(yanis, document["id"], RMC_ANSWERS)
    yanis.post(f"{base}/draft")
    yanis.post(f"{base}/validate")
    signed = yanis.post(f"{base}/sign", json=sign_body()).json()
    assert signed["signature"]["signerRole"] == "Responsable · Communication et Marketing"  # vocabulaire de l'organisation
    assert signed["reference"] == "JCICE-RMC-2026-2026-001"


def test_nothing_is_saved_when_a_step_fails(lina, templates, db, monkeypatch):
    document = ready_dpj(lina)
    files_before = set(Path(os.environ["STORAGE_DIR"]).rglob("*"))
    real_save, calls = storage.save, []

    def failing_save(content, **options):
        calls.append(options["resource_type"])
        if options["resource_type"] == "raw":  # le tracé est déjà déposé quand le Word échoue
            raise ApiException(502, "Le fichier n'a pas pu être enregistré. Réessayez.", "storage_failed")
        return real_save(content, **options)

    monkeypatch.setattr(storage, "save", failing_save)
    failed = lina.post(f"/api/documents/{document['id']}/sign", json=sign_body())
    assert (failed.status_code, failed.json()["code"]) == (502, "storage_failed")
    assert calls == ["image", "raw"]
    assert set(Path(os.environ["STORAGE_DIR"]).rglob("*")) == files_before  # tracé retiré
    db.expire_all()
    stored = db.get(Document, document["id"])
    assert stored.status.value == "ready" and stored.reference is None
    assert db.scalar(select(func.count()).select_from(Signature)) == 0
    assert db.scalar(select(func.count()).select_from(ReferenceCounter)) == 0
    assert db.scalars(select(AuditLog).where(AuditLog.action == "document.signed")).all() == []

    # Une fois le stockage revenu, la signature prend le premier numéro.
    monkeypatch.setattr(storage, "save", real_save)
    signed = lina.post(f"/api/documents/{document['id']}/sign", json=sign_body()).json()
    assert signed["reference"] == "JCICE-DPJ-2026-2026-001"


# ── File « À valider », décision, version suivante, archives ──


def test_queue(lina, sg, templates, maya):
    first = signed_dpj(lina, "Premier", message="À relire en priorité.")
    second = signed_dpj(lina, "Second")
    ready_dpj(lina, "Pas encore signé")
    queue = sg.get("/api/submissions")
    assert queue.status_code == 200
    rows = queue.json()
    assert [row["id"] for row in rows] == [first["id"], second["id"]]  # la plus ancienne en premier
    assert rows[0]["author"]["name"] == "Lina Moreau" and rows[0]["message"] == "À relire en priorité."
    assert rows[0]["status"] == "submitted" and rows[0]["reference"] == "JCICE-DPJ-2026-2026-001"
    assert second["reference"] == "JCICE-DPJ-2026-2026-002"
    # Réservée au SG.
    assert maya.get("/api/submissions").status_code == 403
    assert lina.get(f"/api/submissions/{first['id']}").status_code == 403
    detail = sg.get(f"/api/submissions/{first['id']}").json()
    assert detail["sections"][0]["title"] == "I. Résumé" and detail["signature"]["message"] == "À relire en priorité."
    assert detail["review"] is None and [v["version"] for v in detail["versions"]] == [1]
    # Le SG lit le Word signé ; un simple membre non, tant qu'il n'est pas archivé.
    assert sg.get(f"/api/documents/{first['id']}/versions/1/file").status_code == 200
    assert maya.get(f"/api/documents/{first['id']}/versions/1/file").status_code == 404


def test_signed_returned_corrected_signed_again_archived(lina, sg, maya, templates, db, mails):
    """Critère de fin du lot : signé, renvoyé, corrigé, signé en v2, puis archivé."""
    document = signed_dpj(lina)
    base = f"/api/documents/{document['id']}"
    v1_code = document["signature"]["verificationCode"]

    # Renvoi : le motif est obligatoire.
    assert messages(sg.post(f"/api/submissions/{document['id']}/correction", json={"reason": "  "})) == {
        "reason": "Ce champ est obligatoire."
    }
    mails.clear()
    returned = sg.post(f"/api/submissions/{document['id']}/correction", json={"reason": "Précisez le budget."})
    assert returned.status_code == 200
    assert returned.json()["status"] == "to_correct" and returned.json()["review"]["reason"] == "Précisez le budget."
    assert sg.get("/api/submissions").json() == []
    again = sg.post(f"/api/submissions/{document['id']}/archive")
    assert (again.status_code, again.json()["code"]) == (409, "already_reviewed")
    (to, subject, body), = mails
    assert to == "lina@jci-cotonou-etoile.test" and subject == "Correction demandée : Jardins ouverts"
    assert "Précisez le budget." in body

    # L'auteur voit le motif, puis crée la version 2 : réponses et texte repris.
    seen = lina.get(base).json()
    assert seen["status"] == "to_correct" and seen["review"]["decision"] == "correction_requested"
    assert seen["canCreateVersion"] is True
    v2 = lina.post(f"{base}/versions")
    assert v2.status_code == 201
    v2 = v2.json()
    assert v2["version"] == 2 and v2["status"] == "draft" and v2["reference"] == "JCICE-DPJ-2026-2026-001"
    assert v2["sections"][0]["body"] == "Texte de resume."
    assert next(q for q in v2["questions"] if q["code"] == "DP-11")["value"] == "200000"
    assert v2["model"]["version"] == 1
    assert [(v["version"], v["status"]) for v in v2["versions"]] == [(1, "to_correct"), (2, "draft")]
    assert v2["signature"] is None and v2["canDelete"] is False
    assert lina.post(f"{base}/versions").json()["code"] == "document_not_signed"

    # Corrigée, validée, signée en v2 : nouveau code, même référence.
    lina.put(f"{base}/sections", json={"sections": [{"position": 2, "body": "Budget : 280 €."}]})
    lina.post(f"{base}/validate")
    signed_v2 = lina.post(f"{base}/sign", json=sign_body()).json()
    assert signed_v2["status"] == "submitted" and signed_v2["version"] == 2
    assert signed_v2["signature"]["verificationCode"] != v1_code
    assert signed_v2["reference"] == "JCICE-DPJ-2026-2026-001"
    assert "Budget : 280 €." in word_text(lina.get(f"{base}/versions/2/file").content)
    submitted = lina.post(f"{base}/versions")
    assert (submitted.status_code, submitted.json()["code"]) == (409, "document_submitted")

    # Archivée.
    mails.clear()
    archived = sg.post(f"/api/submissions/{document['id']}/archive").json()
    assert archived["status"] == "archived" and archived["review"]["decision"] == "archived"
    assert archived["review"]["reason"] is None
    assert [(v["version"], v["status"]) for v in archived["versions"]] == [(1, "to_correct"), (2, "archived")]
    assert [subject for _, subject, _ in mails] == ["Document archivé : Jardins ouverts"]
    assert lina.get("/api/documents").json()[0]["status"] == "archived"

    # Archives : visibles par tout membre, qui ne lit que la version archivée.
    rows = maya.get("/api/archives").json()
    assert [(row["id"], row["version"], row["author"]["name"]) for row in rows] == [(document["id"], 2, "Lina Moreau")]
    shown = maya.get(f"/api/archives/{document['id']}").json()
    assert shown["version"] == 2 and [v["version"] for v in shown["versions"]] == [2]
    assert "Budget : 280 €." in shown["sections"][2]["body"]
    assert shown["sections"][4]["tables"][0]["rows"][0] == ["Bois", "150000"]
    assert maya.get(f"{base}/versions/2/file").status_code == 200
    assert maya.get(f"{base}/versions/1/file").status_code == 404
    assert maya.get(f"/api/archives/{document['id']}?version=1").status_code == 404
    # Le SG voit toutes les versions signées dans l'historique.
    assert [v["version"] for v in sg.get(f"/api/archives/{document['id']}").json()["versions"]] == [1, 2]
    assert maya.get("/api/archives?type=RMC").json() == []
    assert len(maya.get("/api/archives?search=jardins").json()) == 1

    # Depuis une version archivée, une nouvelle version reste possible (D7).
    assert lina.post(f"{base}/versions").json()["version"] == 3
    assert [row["version"] for row in maya.get("/api/archives").json()] == [2]

    actions = [a.action for a in db.scalars(select(AuditLog).where(AuditLog.target_id == document["id"]).order_by(AuditLog.id))]
    assert actions[-6:] == [
        "document.correction_requested", "document.version_created", "document.draft_validated",
        "document.signed", "document.archived", "document.version_created",
    ]


def test_secretary_reviews_own_document(sg, templates, db, mails):
    """D8 : le SG peut valider son propre document, avec une trace dans le journal."""
    document = signed_dpj(sg, "Projet du secrétariat")
    assert mails == []  # pas d'e-mail à soi-même
    assert [row["id"] for row in sg.get("/api/submissions").json()] == [document["id"]]
    assert sg.post(f"/api/submissions/{document['id']}/archive").status_code == 200
    log = db.scalars(select(AuditLog).where(AuditLog.action == "document.archived")).one()
    assert log.data["own_document"] is True
    assert mails == []
    review = db.scalars(select(Review)).one()
    assert review.reviewer_id == user(db, "camille").id


def test_submission_of_another_organisation_or_unsigned(sg, lina, templates):
    ready = ready_dpj(lina)
    assert sg.get(f"/api/submissions/{ready['id']}").status_code == 404
    assert sg.post(f"/api/submissions/{ready['id']}/archive").status_code == 404
    assert sg.get("/api/submissions/999999").status_code == 404
    assert sg.get("/api/archives/999999").status_code == 404
