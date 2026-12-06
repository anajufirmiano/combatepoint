"""Checklist jurídica/LGPD de 05/12/2026: prova de aceite, idade, minimização,
cópia dos dados, denúncias, retenção e documentos legais."""

from datetime import UTC, date, datetime, timedelta

from sqlalchemy import select

from app.core.config import settings
from app.models import (
    ConsentRecord,
    EmailVerificationCode,
    Notification,
    PasswordResetCode,
    User,
)
from app.services import account, retention
from tests.conftest import auth, register, signup_gym, verify

REGISTER = "/api/v1/auth/register"


def _birth(years: int) -> str:
    return date(date.today().year - years, 1, 1).isoformat()


def athlete_body(email: str, years: int = 30, **extra) -> dict:
    return {
        "email": email,
        "password": "senha-forte-123",
        "role": "athlete",
        "accept_terms": True,
        "full_name": "Atleta Teste",
        "birth_date": _birth(years),
        "sex": "female",
        "modality": {"modality_id": 1, "rank_id": 1},
        **extra,
    }


async def _records(db, user_id) -> list[ConsentRecord]:
    rows = await db.scalars(
        select(ConsentRecord)
        .where(ConsentRecord.user_id == user_id)
        .order_by(ConsentRecord.created_at, ConsentRecord.kind)
    )
    return list(rows)


# --- Itens 1 e 2: aceite com data, hora, versão e IP --------------------------------


async def test_register_records_terms_version_time_and_ip(client, db):
    r = await client.post(REGISTER, json=athlete_body("prova@example.com"))
    assert r.status_code == 201, r.text
    records = await _records(db, r.json()["user"]["id"])
    assert [x.kind for x in records] == ["terms"]
    rec = records[0]
    assert rec.version == settings.terms_version
    assert rec.accepted_at and rec.ip  # o cliente de teste tem IP


async def test_reaccept_appends_history_instead_of_overwriting(client, db):
    tokens = await register(client, "historico@example.com", "athlete")
    user = await db.get(User, tokens["user"]["id"])
    user.terms_version = "versao-antiga"
    await db.commit()
    r = await client.post(
        "/api/v1/me/accept-terms", headers=auth(tokens), json={"accept_terms": True}
    )
    assert r.status_code == 200, r.text
    records = await _records(db, user.id)
    assert [x.kind for x in records] == ["terms", "terms"]


# --- Itens 3 e 4: idade, criança e maioridade de academia ----------------------------


async def test_child_needs_guardian_name(client, db):
    base = athlete_body("crianca@example.com", years=9, guardian_consent=True)
    r = await client.post(REGISTER, json=base)
    assert r.status_code == 422 and "12 anos" in r.text
    r = await client.post(REGISTER, json={**base, "guardian_name": "Ana"})
    assert r.status_code == 422  # precisa do nome completo
    r = await client.post(REGISTER, json={**base, "guardian_name": "  Maria   da Silva "})
    assert r.status_code == 201, r.text
    records = await _records(db, r.json()["user"]["id"])
    guardian = next(x for x in records if x.kind == "guardian")
    assert guardian.detail == "Maria da Silva"


async def test_teen_needs_consent_but_not_guardian_name(client, db):
    base = athlete_body("adolescente@example.com", years=15)
    assert (await client.post(REGISTER, json=base)).status_code == 422
    r = await client.post(REGISTER, json={**base, "guardian_consent": True})
    assert r.status_code == 201, r.text
    records = await _records(db, r.json()["user"]["id"])
    assert sorted(x.kind for x in records) == ["guardian", "terms"]


async def test_adult_does_not_store_guardian_fields(client, db):
    body = athlete_body("adulto@example.com", guardian_consent=True, guardian_name="Fulano Tal")
    r = await client.post(REGISTER, json=body)
    assert r.status_code == 201
    user = await db.get(User, r.json()["user"]["id"])
    assert user.guardian_consent_at is None
    assert [x.kind for x in await _records(db, user.id)] == ["terms"]


async def test_gym_signup_requires_adult_declaration(client, db):
    body = {
        "email": "dono@example.com",
        "password": "senha-forte-123",
        "role": "gym",
        "accept_terms": True,
        "gym": signup_gym(),
    }
    r = await client.post(REGISTER, json=body)
    assert r.status_code == 422 and "18 anos" in r.text
    r = await client.post(REGISTER, json={**body, "adult_declaration": True})
    assert r.status_code == 201, r.text
    kinds = sorted(x.kind for x in await _records(db, r.json()["user"]["id"]))
    assert kinds == ["adult", "terms"]


async def test_old_gym_account_declares_adult_on_new_terms(client, db):
    tokens = await register(client, "academia-antiga@example.com", "gym")
    user = await db.get(User, tokens["user"]["id"])
    user.terms_version = None
    for rec in await _records(db, user.id):
        await db.delete(rec)
    await db.commit()
    me = (await client.get("/api/v1/me", headers=auth(tokens))).json()
    assert me["terms_pending"] and me["consent_requirement"] == "adult"
    url = "/api/v1/me/accept-terms"
    r = await client.post(url, headers=auth(tokens), json={"accept_terms": True})
    assert r.status_code == 422
    r = await client.post(
        url, headers=auth(tokens), json={"accept_terms": True, "adult_declaration": True}
    )
    assert r.status_code == 200 and r.json()["consent_requirement"] == "none"


# --- Item 6: minimização ---------------------------------------------------------------


async def test_home_location_is_no_longer_stored(client, athlete):
    profile = {
        "full_name": "Atleta",
        "birth_date": "1994-03-10",
        "sex": "female",
        "home_location": {"lat": -22.97, "lng": -43.18},  # app antigo ainda pode mandar
        "modalities": [{"modality_id": 1, "rank_id": 2}],
    }
    r = await client.put("/api/v1/me/athlete-profile", headers=auth(athlete), json=profile)
    assert r.status_code == 200, r.text
    assert "home_location" not in r.json()


# --- Item 10: baixar meus dados ----------------------------------------------------


async def test_export_has_my_data_without_secrets(client, athlete):
    r = await client.get("/api/v1/me/export", headers=auth(athlete))
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["conta"]["email"] == "atleta@example.com"
    assert "password_hash" not in data["conta"]
    assert data["perfil_atleta"][0]["full_name"] == "Pessoa Teste"
    assert data["aceites"][0]["kind"] == "terms"
    assert data["modalidades"] and data["presencas"] == []
    assert (await client.get("/api/v1/me/export")).status_code == 401


# --- Item 24: denúncias -------------------------------------------------------------


async def test_report_checks_target_and_alerts_moderation(client, athlete, monkeypatch):
    sent: list[tuple[str, str, str]] = []

    async def fake_send(to, subject, body, html_body=None):
        sent.append((to, subject, body))
        return True

    monkeypatch.setattr(account, "send_email", fake_send)
    other = await register(client, "denunciado@example.com", "athlete")

    r = await client.post(
        "/api/v1/reports",
        headers=auth(athlete),
        json={
            "target_type": "photo",
            "target_id": other["user"]["id"],  # não é uma foto
            "reason": "Uso sem autorização",
        },
    )
    assert r.status_code == 404

    r = await client.post(
        "/api/v1/reports",
        headers=auth(athlete),
        json={
            "target_type": "user",
            "target_id": other["user"]["id"],
            "reason": "Uso de imagem sem autorização / direito autoral",
        },
    )
    assert r.status_code == 201, r.text
    assert len(sent) == 1
    to, subject, body = sent[0]
    assert to == settings.privacy_contact_email and "denúncia" in subject
    assert "direito autoral" in body and "atleta@example.com" not in body


# --- Item 28: retenção -------------------------------------------------------------


async def test_retention_purges_only_expired_data(client, db, athlete):
    old = datetime.now(UTC) - timedelta(days=400)
    user_id = athlete["user"]["id"]
    db.add_all(
        [
            PasswordResetCode(user_id=user_id, code_hash="x" * 64, expires_at=old),
            EmailVerificationCode(user_id=user_id, code_hash="y" * 64, expires_at=old),
            Notification(user_id=user_id, type="event_reminder", title="antiga", created_at=old),
            Notification(user_id=user_id, type="event_reminder", title="nova"),
        ]
    )
    r = await client.post(REGISTER, json=athlete_body("nunca-confirmou@example.com"))
    stale = await db.get(User, r.json()["user"]["id"])
    stale.created_at = datetime.now(UTC) - timedelta(days=retention.UNVERIFIED_ACCOUNT_DAYS + 1)
    await db.commit()

    counts = await retention.purge_expired(db)
    assert counts["codigos_senha"] == 1 and counts["codigos_email"] == 1
    assert counts["contas_nao_confirmadas"] == 1 and counts["notificacoes"] == 1
    db.expire_all()
    assert await db.get(User, user_id) is not None  # conta confirmada fica
    titles = list(await db.scalars(select(Notification.title)))
    assert titles == ["nova"]


# --- Itens 9, 23, 25 e 27: documentos legais ------------------------------------------


async def test_legal_pages_have_footer_contact_and_processors(client, monkeypatch):
    monkeypatch.setattr(settings, "privacy_officer_name", "Pessoa Encarregada")
    monkeypatch.setattr(settings, "hosting_provider", "Provedora Exemplo")
    monkeypatch.delenv("DATABRICKS_HOST", raising=False)
    for path in ("/legal/termos", "/legal/privacidade"):
        html = (await client.get(path)).text
        assert 'href="termos"' in html and 'href="privacidade"' in html
        assert "Pessoa Encarregada" in html and settings.privacy_contact_email in html
        assert "set-cookie" not in (await client.get(path)).headers
    privacy = (await client.get("/legal/privacidade")).text
    assert "Provedora Exemplo" in privacy and "Expo" in privacy
    assert "Databricks" not in privacy
    assert "treinar modelos de inteligência artificial" in privacy
    assert "3 dias úteis" in privacy

    monkeypatch.setenv("DATABRICKS_HOST", "https://exemplo.cloud.databricks.com")
    assert "Databricks" in (await client.get("/legal/privacidade")).text


async def test_unverified_registration_flow_still_works(client):
    r = await client.post(REGISTER, json=athlete_body("fluxo@example.com"))
    tokens = await verify(client, r.json())
    me = (await client.get("/api/v1/me", headers=auth(tokens))).json()
    assert me["terms_pending"] is False and me["consent_requirement"] == "none"
