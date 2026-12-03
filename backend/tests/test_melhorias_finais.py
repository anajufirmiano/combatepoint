import httpx
import pytest

from app.core.config import settings
from app.models.enums import UserRole
from app.services import telegram
from tests.conftest import PROFILE, auth, create_gym, register, signup_gym, upload_image
from tests.test_media import _checked_in_athlete

# --- Mural do treino ------------------------------------------------------------------


async def _post(client, tokens, occ_id, n):
    imgs = [await upload_image(client, tokens) for _ in range(n)]
    return await client.post(
        f"/api/v1/occurrences/{occ_id}/photos",
        headers=auth(tokens),
        json={"media_ids": [i["id"] for i in imgs]},
    )


async def test_mural_limit_is_three_photos_per_person(client, gym_owner, db, fake_push):
    assert settings.max_photos_per_user_per_occurrence == 3
    athlete, _, occ_id = await _checked_in_athlete(client, gym_owner, db)
    assert (await _post(client, athlete, occ_id, 2)).status_code == 201
    r = await _post(client, athlete, occ_id, 2)
    assert r.status_code == 422
    assert "ainda pode postar 1" in r.json()["detail"]
    assert (await _post(client, athlete, occ_id, 1)).status_code == 201
    assert (await _post(client, athlete, occ_id, 1)).status_code == 422

    # a academia anfitriã tem a mesma cota no mural, separada da dos atletas
    assert (await _post(client, gym_owner, occ_id, 3)).status_code == 201
    assert (await _post(client, gym_owner, occ_id, 1)).status_code == 422

    mural = (await client.get(f"/api/v1/occurrences/{occ_id}/photos", headers=auth(athlete))).json()
    assert len(mural["items"]) == 6


async def test_mural_needs_confirmed_check_in_or_host(client, gym_owner, db):
    athlete, gym, occ_id = await _checked_in_athlete(client, gym_owner, db)
    # outra academia não posta no mural de um treino que não é dela
    other = await register(client, "outra@example.com", "gym", gym=signup_gym("Outra"))
    r = await _post(client, other, occ_id, 1)
    assert r.status_code == 403
    # atleta sem check-in
    stranger = await register(client, "sem-checkin@example.com", "athlete")
    await client.put("/api/v1/me/athlete-profile", headers=auth(stranger), json=PROFILE)
    r = await _post(client, stranger, occ_id, 1)
    assert r.status_code == 403
    assert "check-in" in r.json()["detail"]


async def test_mural_author_and_host_can_delete(client, gym_owner, db):
    athlete, _, occ_id = await _checked_in_athlete(client, gym_owner, db)
    mine, theirs = (await _post(client, athlete, occ_id, 2)).json()
    intruder = await register(client, "intruso@example.com", "athlete")
    r = await client.delete(f"/api/v1/photos/{mine['id']}", headers=auth(intruder))
    assert r.status_code == 403

    r = await client.delete(f"/api/v1/photos/{mine['id']}", headers=auth(athlete))
    assert r.status_code == 204
    r = await client.delete(f"/api/v1/photos/{theirs['id']}", headers=auth(gym_owner))
    assert r.status_code == 204
    mural = (await client.get(f"/api/v1/occurrences/{occ_id}/photos", headers=auth(athlete))).json()
    assert mural["items"] == []
    # apagar libera a cota
    assert (await _post(client, athlete, occ_id, 3)).status_code == 201


# --- Perfis -------------------------------------------------------------------------


async def test_gym_head_instructor_and_whatsapp(client, gym_owner):
    gym = await create_gym(client, gym_owner, name="Copa Fight")
    assert gym["head_instructor"] is None
    assert gym["is_verified"] is False
    r = await client.patch(
        f"/api/v1/gyms/{gym['id']}",
        headers=auth(gym_owner),
        json={"head_instructor": "  Prof.  Ana Souza ", "whatsapp": "21999990000"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["head_instructor"] == "Prof. Ana Souza"
    assert r.json()["whatsapp"] == "21999990000"


async def test_verified_badge_comes_from_database(client, gym_owner, athlete, db):
    from sqlalchemy import update

    from app.models import Gym

    gym = await create_gym(client, gym_owner, name="Copa Fight")
    await db.execute(update(Gym).where(Gym.id == gym["id"]).values(is_verified=True))
    await db.commit()
    detail = (await client.get(f"/api/v1/gyms/{gym['id']}", headers=auth(athlete))).json()
    assert detail["is_verified"] is True
    item = (
        await client.get("/api/v1/gyms/directory", headers=auth(athlete), params={"q": "copa"})
    ).json()[0]
    assert item["is_verified"] is True
    # a academia não se autoverifica
    r = await client.patch(
        f"/api/v1/gyms/{gym['id']}", headers=auth(gym_owner), json={"is_verified": False}
    )
    assert r.status_code == 200
    assert r.json()["is_verified"] is True


# --- Telegram -----------------------------------------------------------------------


@pytest.fixture
def telegram_env(monkeypatch):
    monkeypatch.setattr(settings, "telegram_bot_token", "123:abc")
    monkeypatch.setattr(settings, "telegram_admin_chat_id", "999")
    sent: list[dict] = []

    async def fake_post(url, payload):
        sent.append({"url": url, "json": payload})

    monkeypatch.setattr(telegram, "_post", fake_post)
    return sent


async def test_telegram_is_silent_without_env(client, monkeypatch):
    calls = []

    async def boom(url, payload):
        calls.append(1)
        raise AssertionError("não deveria chamar o Telegram")

    monkeypatch.setattr(telegram, "_post", boom)
    assert not telegram.enabled()
    assert await telegram.notify_signup(UserRole.ATHLETE, "Ana") is False
    await register(client, "quieto@example.com", "athlete")
    assert calls == []


async def test_telegram_notifies_new_signups(client, telegram_env):
    await register(client, "novo@example.com", "athlete", full_name="Ana <Júlia>")
    await register(client, "academia-nova@example.com", "gym", gym=signup_gym("Leão BJJ"))
    assert len(telegram_env) == 2
    athlete_msg, gym_msg = (m["json"] for m in telegram_env)
    assert telegram_env[0]["url"] == "https://api.telegram.org/bot123:abc/sendMessage"
    assert athlete_msg["chat_id"] == "999"
    assert "Novo atleta" in athlete_msg["text"] and "Ana &lt;Júlia&gt;" in athlete_msg["text"]
    assert "Nova academia" in gym_msg["text"] and "Leão BJJ" in gym_msg["text"]
    assert "Manaus - AM" in gym_msg["text"]


async def test_telegram_failure_does_not_break_signup(client, monkeypatch):
    monkeypatch.setattr(settings, "telegram_bot_token", "123:abc")
    monkeypatch.setattr(settings, "telegram_admin_chat_id", "999")

    async def down(url, payload):
        raise httpx.ConnectError("sem rede")

    monkeypatch.setattr(telegram, "_post", down)
    assert await telegram.notify_signup(UserRole.GYM, "Leão") is False
    await register(client, "resiliente@example.com", "athlete")
