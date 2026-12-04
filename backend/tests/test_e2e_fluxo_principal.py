"""Jornada completa do CombatePoint, de ponta a ponta, num único teste contínuo.

Academia e atleta se cadastram (com confirmação de e-mail lida da "caixa de entrada"
simulada), a academia publica treinos, o atleta encontra no mapa/agenda, confirma
presença, faz check-in, posta foto, edita o perfil, usa denúncia/bloqueio e, no fim,
exclui a conta. Nenhum serviço externo é chamado: e-mail e push são simulados e o
armazenamento de fotos é local (fixture de sessão do conftest).
"""

import re
from datetime import UTC, datetime, timedelta

import pytest

from app.core.config import settings
from tests.conftest import (
    COPACABANA,
    IPANEMA,
    PROFILE,
    auth,
    next_weekday,
    signup_gym,
    start_now,
    upload_image,
)

API = "/api/v1"
PASSWORD = "senha-forte-123"


class Inbox:
    """Substitui o envio real de e-mail: guarda as mensagens para o teste ler o código."""

    def __init__(self):
        self.messages: list[dict] = []

    async def send(self, to, subject, body, html_body=None):
        self.messages.append({"to": to, "subject": subject, "body": body})
        return True

    def last_code(self, to: str) -> str:
        for msg in reversed(self.messages):
            if msg["to"] == to:
                return re.search(r"\b(\d{6})\b", msg["body"]).group(1)
        raise AssertionError(f"Nenhum e-mail para {to}")


@pytest.fixture
def inbox(monkeypatch):
    box = Inbox()
    monkeypatch.setattr("app.services.auth.send_email", box.send)
    # Sem o atalho de desenvolvimento: o código só chega pelo "e-mail"
    monkeypatch.setattr(settings, "password_reset_debug", False)
    return box


async def _signup_and_verify(client, inbox, body: dict) -> dict:
    r = await client.post(f"{API}/auth/register", json=body)
    assert r.status_code == 201, r.text
    created = r.json()
    assert created["verification_required"] is True
    assert "access_token" not in created and created.get("debug_code") is None

    # Conta não confirmada não entra: o app abre a tela do código
    r = await client.post(f"{API}/auth/login", json={"email": body["email"], "password": PASSWORD})
    assert r.status_code == 403 and r.headers["X-Error-Code"] == "email_not_verified"

    # Código errado não passa; o certo devolve a sessão
    r = await client.post(
        f"{API}/auth/verify-email", json={"email": body["email"], "code": "000000"}
    )
    assert r.status_code in (400, 422), r.text
    r = await client.post(
        f"{API}/auth/verify-email",
        json={"email": body["email"], "code": inbox.last_code(body["email"])},
    )
    assert r.status_code == 200, r.text
    session = r.json()
    assert session["access_token"] and session["refresh_token"]
    return session


async def test_e2e_fluxo_principal(client, db, inbox, fake_push):
    # --- 1. Catálogo público usado nos formulários de cadastro ---------------------------
    modalities = (await client.get(f"{API}/catalog/modalities")).json()
    by_slug = {m["slug"]: m for m in modalities}
    assert {"bjj", "muay_thai"} <= set(by_slug)
    bjj_ranks = {r["name"]: r for r in by_slug["bjj"]["ranks"]}
    mt_ranks = {r["name"]: r for r in by_slug["muay_thai"]["ranks"]}

    # --- 2. Cadastro da academia (perfil Academia / Organizador) -------------------------
    gym_session = await _signup_and_verify(
        client,
        inbox,
        {
            "email": "dono@copafight.com",
            "password": PASSWORD,
            "role": "gym",
            "accept_terms": True,
            "gym": signup_gym(
                "Copa Fight",
                street="Rua Barata Ribeiro",
                neighborhood="Copacabana",
                city="Rio de Janeiro",
                state="RJ",
                location=COPACABANA,
                modality_ids=[by_slug["bjj"]["id"], by_slug["muay_thai"]["id"]],
            ),
        },
    )
    G = auth(gym_session)
    assert gym_session["user"]["role"] == "gym"
    my_gyms = (await client.get(f"{API}/me/gyms", headers=G)).json()
    assert [g["name"] for g in my_gyms] == ["Copa Fight"]
    gym = my_gyms[0]

    # Edição de dados da academia
    r = await client.patch(
        f"{API}/gyms/{gym['id']}", headers=G, json={"house_rules": "Protetor bucal obrigatório."}
    )
    assert r.status_code == 200 and r.json()["house_rules"] == "Protetor bucal obrigatório."

    # --- 3. Cadastro do atleta com várias modalidades -----------------------------------
    athlete_email = "lutador@example.com"
    athlete_session = await _signup_and_verify(
        client,
        inbox,
        {
            "email": athlete_email,
            "password": PASSWORD,
            "role": "athlete",
            "accept_terms": True,
            "full_name": "Rafa Lutador",
            "birth_date": "1994-03-10",
            "sex": "male",
            "modalities": [
                {"modality_id": by_slug["bjj"]["id"], "rank_id": bjj_ranks["Roxa"]["id"]},
                {"modality_id": by_slug["muay_thai"]["id"], "rank_id": mt_ranks["Vermelha"]["id"]},
            ],
        },
    )
    A = auth(athlete_session)
    profile = (await client.get(f"{API}/me/athlete-profile", headers=A)).json()
    assert {m["modality"]["slug"] for m in profile["modalities"]} == {"bjj", "muay_thai"}

    # --- 4. Sessão: renovação de token e logout ------------------------------------------
    r = await client.post(
        f"{API}/auth/refresh", json={"refresh_token": athlete_session["refresh_token"]}
    )
    assert r.status_code == 200, r.text
    rotated = r.json()
    r = await client.post(f"{API}/auth/logout", json={"refresh_token": rotated["refresh_token"]})
    assert r.status_code == 204
    r = await client.post(f"{API}/auth/refresh", json={"refresh_token": rotated["refresh_token"]})
    assert r.status_code == 401
    r = await client.post(f"{API}/auth/login", json={"email": athlete_email, "password": PASSWORD})
    assert r.status_code == 200, r.text
    athlete_tokens = r.json()
    A = auth(athlete_tokens)

    # --- 5. Permissões entre perfis -----------------------------------------------------
    open_mat_body = {
        "title": "Open Mat BJJ",
        "training_type": "open_mat",
        "modality_ids": [by_slug["bjj"]["id"]],
        "start_date": next_weekday(5).isoformat(),
        "start_time": "15:00",
        "duration_minutes": 120,
        "recurrence": {"by_weekday": ["SA"]},
        "publish": True,
    }
    r = await client.post(f"{API}/gyms/{gym['id']}/events", headers=A, json=open_mat_body)
    assert r.status_code == 403, "atleta não cria treino"
    r = await client.patch(f"{API}/gyms/{gym['id']}", headers=A, json={"name": "Invadida"})
    assert r.status_code == 403, "atleta não edita academia"

    # --- 6. Academia publica os treinos -------------------------------------------------
    r = await client.post(f"{API}/gyms/{gym['id']}/events", headers=G, json=open_mat_body)
    assert r.status_code == 201, r.text
    open_mat = r.json()
    r = await client.post(
        f"{API}/gyms/{gym['id']}/events",
        headers=G,
        json={
            "title": "Sparring Muay Thai",
            "training_type": "open_sparring",
            "modality_ids": [by_slug["muay_thai"]["id"]],
            "start_date": next_weekday(5).isoformat(),
            "start_time": "09:00",
            "duration_minutes": 90,
            "access_mode": "approval_required",
            "publish": True,
        },
    )
    assert r.status_code == 201, r.text
    sparring = r.json()

    # Edição do treino
    r = await client.patch(
        f"{API}/events/{open_mat['id']}", headers=G, json={"description": "Todas as faixas."}
    )
    assert r.status_code == 200 and r.json()["description"] == "Todas as faixas."

    # --- 7. Atleta encontra os treinos: agenda, filtros, mapa e diretório ----------------
    near = {
        "lat": IPANEMA["lat"],
        "lng": IPANEMA["lng"],
        "radius_km": 10,
        "date_to": (datetime.now(UTC) + timedelta(days=6, hours=23)).isoformat(),
    }
    agenda = (await client.get(f"{API}/occurrences/search", params=near, headers=A)).json()
    assert [o["title"] for o in agenda] == ["Sparring Muay Thai", "Open Mat BJJ"]
    assert 2000 < agenda[0]["distance_m"] < 4000  # Ipanema → Copacabana, ~3 km

    only_bjj = await client.get(
        f"{API}/occurrences/search",
        params={**near, "modality_ids": [by_slug["bjj"]["id"]]},
        headers=A,
    )
    assert [o["title"] for o in only_bjj.json()] == ["Open Mat BJJ"]
    far = {**near, "lat": -23.5614, "lng": -46.6559}  # São Paulo
    assert (await client.get(f"{API}/occurrences/search", params=far, headers=A)).json() == []

    pins = (await client.get(f"{API}/occurrences/map", params=near, headers=A)).json()
    assert len(pins) == 1  # um pino por academia

    directory = await client.get(f"{API}/gyms/directory", params={"q": "copa"}, headers=A)
    assert [g["name"] for g in directory.json()] == ["Copa Fight"]

    # --- 8. Presença: confirmar, cancelar, confirmar de novo; aprovação da academia -----
    open_occ = next(o for o in agenda if o["title"] == "Open Mat BJJ")["id"]
    spar_occ = sparring["upcoming_occurrences"][0]["id"]

    url = f"{API}/occurrences/{open_occ}/attendance"
    assert (await client.post(url, headers=A, json={})).json()["status"] == "confirmed"
    assert (await client.delete(url, headers=A)).json()["status"] == "cancelled_by_athlete"
    assert (await client.post(url, headers=A, json={})).json()["status"] == "confirmed"

    r = await client.post(f"{API}/occurrences/{spar_occ}/attendance", headers=A, json={})
    assert r.status_code == 201 and r.json()["status"] == "pending"
    attendees = (await client.get(f"{API}/occurrences/{spar_occ}/attendees", headers=G)).json()
    assert [a["full_name"] for a in attendees] == ["Rafa Lutador"]
    r = await client.post(f"{API}/attendances/{attendees[0]['attendance_id']}/approve", headers=G)
    assert r.status_code == 200 and r.json()["status"] == "confirmed"

    mine = (await client.get(f"{API}/me/attendances", headers=A)).json()
    assert {m["status"] for m in mine} == {"confirmed"} and len(mine) == 2

    # --- 9. Check-in por GPS na janela do treino ---------------------------------------
    await start_now(db, open_occ)
    r = await client.post(
        f"{API}/occurrences/{open_occ}/check-in",
        headers=A,
        json={"method": "gps", "location": COPACABANA},
    )
    assert r.status_code == 200 and r.json()["checkin_method"] == "gps", r.text

    # --- 10. Foto do treino, favorito e perfil com avatar -------------------------------
    photo = await upload_image(client, athlete_tokens)
    r = await client.post(
        f"{API}/occurrences/{open_occ}/photos",
        headers=A,
        json={"media_ids": [photo["id"]], "caption": "Treino pesado"},
    )
    assert r.status_code == 201, r.text
    feed = (await client.get(f"{API}/gyms/{gym['id']}/photos", headers=G)).json()
    assert [p["caption"] for p in feed["items"]] == ["Treino pesado"]

    assert (await client.put(f"{API}/gyms/{gym['id']}/favorite", headers=A)).status_code == 204
    favs = (await client.get(f"{API}/me/favorites", headers=A)).json()
    assert [f["gym"]["name"] for f in favs] == ["Copa Fight"]

    avatar = await upload_image(client, athlete_tokens, purpose="avatar")
    r = await client.put(
        f"{API}/me/athlete-profile",
        headers=A,
        json={**PROFILE, "full_name": "Rafa Lutador", "avatar_id": avatar["id"]},
    )
    assert r.status_code == 200 and r.json()["avatar_url"] == avatar["url"], r.text

    # --- 11. Academia cancela o sparring: o atleta é avisado ---------------------------
    r = await client.post(
        f"{API}/occurrences/{spar_occ}/cancel", headers=G, json={"reason": "Professor doente"}
    )
    assert r.status_code == 200, r.text
    inbox_items = (await client.get(f"{API}/me/notifications", headers=A)).json()["items"]
    assert any(n["type"] == "occurrence_cancelled" for n in inbox_items), inbox_items

    # --- 12. Segurança: denúncia e bloqueio entre atletas ------------------------------
    other = await _signup_and_verify(
        client,
        inbox,
        {
            "email": "chato@example.com",
            "password": PASSWORD,
            "role": "athlete",
            "accept_terms": True,
            "full_name": "Atleta Chato",
            "birth_date": "1990-01-01",
            "sex": "male",
            "modalities": [
                {"modality_id": by_slug["bjj"]["id"], "rank_id": bjj_ranks["Branca"]["id"]}
            ],
        },
    )
    r = await client.post(
        f"{API}/reports",
        headers=A,
        json={"target_type": "user", "target_id": other["user"]["id"], "reason": "Ofensivo"},
    )
    assert r.status_code == 201 and r.json()["status"] == "open"
    r = await client.post(f"{API}/me/blocks", headers=A, json={"user_id": other["user"]["id"]})
    assert r.status_code == 204
    blocks = (await client.get(f"{API}/me/blocks", headers=A)).json()
    assert [b["name"] for b in blocks] == ["Atleta Chato"]

    # --- 13. LGPD: exclusão da conta (exige a senha) e fim da sessão -------------------
    next_week = open_mat["upcoming_occurrences"][1]["id"]  # a recorrência da semana seguinte
    r = await client.post(f"{API}/occurrences/{next_week}/attendance", headers=A, json={})
    assert r.json()["status"] == "confirmed"
    r = await client.post(f"{API}/me/delete", headers=A, json={"password": "errada"})
    assert r.status_code in (400, 403), r.text
    r = await client.post(f"{API}/me/delete", headers=A, json={"password": PASSWORD})
    assert r.status_code == 204, r.text
    r = await client.post(f"{API}/auth/login", json={"email": athlete_email, "password": PASSWORD})
    assert r.status_code == 401
    assert (await client.get(f"{API}/me", headers=A)).status_code == 401
    # a vaga futura que o atleta excluído ocupava é liberada
    detail = (await client.get(f"{API}/occurrences/{next_week}", headers=G)).json()
    assert detail["confirmed_count"] == 0
    assert (await client.get(f"{API}/occurrences/{next_week}/attendees", headers=G)).json() == []

    # Nenhum push real saiu (o sender é o simulado do conftest)
    assert all(m.token for m in fake_push.sent)
