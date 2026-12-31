"""Lot 8 : modèles généraux (YAML), publiés par le Super Admin pour toutes les organisations."""

from pathlib import Path

import pytest
from sqlalchemy import select

from app.models import AuditLog, GeneralModel
from app.models.enums import DocumentType
from app.models.general_models import ModelError, parse_model
from tests.test_configuration import send_file
from tests.test_documents import (  # noqa: F401
    SMALL_DPJ,
    lina,
    new_dpj,
    nora,
    sg,
    templates,
)

FOLDER = Path(__file__).resolve().parent.parent / "app" / "seeders" / "general_models"


def test_seeded_models(nora):
    rows = nora.get("/api/admin/models").json()
    assert [(r["documentType"], r["version"], r["isActive"]) for r in rows] == [
        ("DPJ", 1, True), ("RMC", 1, True), ("RPJ", 1, True), ("PRO", 1, True),
    ]
    rmc = next(r for r in rows if r["documentType"] == "RMC")
    assert rmc | {"id": None, "createdAt": None} == {
        "id": None, "documentType": "RMC", "version": 1, "title": "Rapport mensuel de commission",
        "fileName": "rapport_commission.yaml", "modelVersion": 1, "isActive": True, "inUse": False,
        "sections": 6, "questions": 6, "createdAt": None,
    }
    detail = nora.get(f"/api/admin/models/{rmc['id']}").json()
    assert detail["source"] == (FOLDER / "rapport_commission.yaml").read_text(encoding="utf-8")
    assert [s["code"] for s in detail["sectionList"]][:2] == ["membres", "essentiel"]
    assert detail["questionList"][0] == {"code": "RC-01", "text": "Qui sont les membres de votre commission ?", "answerType": "table", "required": False}
    pro = nora.get(f"/api/admin/models/{rows[3]['id']}").json()
    assert pro["sections"] == 0 and pro["questions"] == 8 and "procuration" in pro["fixedText"]


def test_reserved_to_the_super_admin(sg, new_client, nora):
    model_id = nora.get("/api/admin/models").json()[0]["id"]
    for client in (sg, new_client()):
        expected = 403 if client is sg else 401
        assert client.get("/api/admin/models").status_code == expected
        assert send_file(client, "/api/admin/models", SMALL_DPJ.encode(), "dpj.yaml").status_code == expected
        assert client.delete(f"/api/admin/models/{model_id}").status_code == expected
    assert nora.get("/api/admin/models/999999").json()["code"] == "model_not_found"


def test_publish_download_activate_delete(nora, db):
    published = send_file(nora, "/api/admin/models", SMALL_DPJ.encode(), "Mon modèle DPJ.yaml")
    assert published.status_code == 201, published.text
    v2 = published.json()
    assert (v2["documentType"], v2["version"], v2["isActive"], v2["fileName"]) == ("DPJ", 2, True, "Mon modèle DPJ.yaml")
    actives = {r["documentType"]: r["version"] for r in nora.get("/api/admin/models").json() if r["isActive"]}
    assert actives == {"DPJ": 2, "RMC": 1, "RPJ": 1, "PRO": 1}

    source = nora.get(f"/api/admin/models/{v2['id']}/source")
    assert source.status_code == 200 and source.text == SMALL_DPJ
    assert "Mon%20mod%C3%A8le%20DPJ.yaml" in source.headers["content-disposition"]

    v1 = next(r for r in nora.get("/api/admin/models").json() if r["documentType"] == "DPJ" and r["version"] == 1)
    assert nora.post(f"/api/admin/models/{v1['id']}/activate").json()["isActive"] is True
    assert nora.get(f"/api/admin/models/{v2['id']}").json()["isActive"] is False

    # La version active supprimée laisse la place à la plus récente des autres.
    assert nora.delete(f"/api/admin/models/{v1['id']}").status_code == 204
    assert nora.get(f"/api/admin/models/{v2['id']}").json()["isActive"] is True
    actions = [a.action for a in db.scalars(select(AuditLog).where(AuditLog.action.like("model.%")).order_by(AuditLog.id))]
    assert actions == ["model.published", "model.activated", "model.deleted"]


def test_used_model_cannot_be_deleted(nora, lina, templates):
    document = new_dpj(lina)
    model_id = document["model"]["id"]
    assert nora.get(f"/api/admin/models/{model_id}").json()["inUse"] is True
    refused = nora.delete(f"/api/admin/models/{model_id}")
    assert (refused.status_code, refused.json()["code"]) == (409, "model_in_use")


@pytest.mark.parametrize(
    ("source", "message"),
    [
        ("document_type: [", "n'est pas un YAML valide (ligne"),
        ("- liste", "doit commencer par « document_type: … »"),
        ("document_type: facture", "« facture » inconnu"),
        ("document_type: rapport_commission\nquestions: []", "« sections » est obligatoire"),
        (SMALL_DPJ.replace("feeds: [resume]", "feeds: [budget]"), "cite la rubrique « budget », qui n'existe pas"),
        (SMALL_DPJ.replace("answer_type: text_short", "answer_type: fichier"), "type de réponse « fichier » inconnu"),
        (SMALL_DPJ.replace("code: resume,", "code: Résumé,"), "en minuscules"),
        (SMALL_DPJ.replace("answer_type: text_short", "answer_type: table"), "au moins une colonne"),
        (SMALL_DPJ.replace("project_title: true", "project_title: true, show_if: {DP-02: oui}"), "« show_if » n'est pas encore pris en charge"),
        (SMALL_DPJ.replace("project_title: true", "project_title: true, prefill_from: {type: rapport_projet, question: RP-01}"), "« prefill_from » ne sert que"),
        (SMALL_DPJ + '  - {code: DP-01, text: "Encore ?", answer_type: text_long, feeds: [resume]}\n', "ce code est utilisé deux fois"),
        ("document_type: procuration\nfields: [{code: a, label: A, type: text}]", "« fixed_text » est obligatoire"),
    ],
)
def test_invalid_models(nora, source, message):
    with pytest.raises(ModelError, match=None) as error:
        parse_model(source)
    assert message in str(error.value)
    response = send_file(nora, "/api/admin/models", source.encode(), "x.yaml")
    assert (response.status_code, response.json()["code"]) == (422, "model_invalid")
    assert message in response.json()["detail"]


def test_upload_must_be_utf8_text(nora):
    response = send_file(nora, "/api/admin/models", "document_type: procuration é".encode("latin-1"), "x.yaml")
    assert (response.status_code, response.json()["code"]) == (422, "model_invalid")
    assert send_file(nora, "/api/admin/models", b"x" * (200 * 1024 + 1), "x.yaml").status_code == 413


def test_parse_seed_files():
    types = {parse_model(path.read_text(encoding="utf-8"))[0] for path in FOLDER.glob("*.yaml")}
    assert types == set(DocumentType)
    _, definition = parse_model((FOLDER / "rapport_projet.yaml").read_text(encoding="utf-8"))
    rp07 = next(q for q in definition["questions"] if q["code"] == "RP-07")
    assert rp07["prefill_from"] == {"type": "DPJ", "question": "DP-09"}
    assert [c["code"] for c in rp07["columns"]] == ["indicateur", "valeur_prevue", "valeur_realisee", "observation"]


def test_seeder_keeps_published_versions(nora, db):
    from app.seeders.general_models_seeder import seed_general_models

    send_file(nora, "/api/admin/models", SMALL_DPJ.encode(), "dpj.yaml")
    assert seed_general_models(db) == []  # chaque type a déjà un modèle : rien n'est écrasé
    assert db.scalars(select(GeneralModel).where(GeneralModel.is_active, GeneralModel.document_type == "DPJ")).one().version == 2
