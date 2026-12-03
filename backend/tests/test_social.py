from sqlalchemy import func, select

from app.models import Event, Gym, MediaAsset, User
from tests.conftest import (
    athlete_with_profile,
    auth,
    create_event,
    create_gym,
    register,
    upload_image,
)


async def test_favorites(client, gym_owner):
    athlete = await athlete_with_profile(client)
    gym = await create_gym(client, gym_owner)
    other_gym = await create_gym(client, gym_owner, name="Sem treinos")
    await create_event(client, gym_owner, gym["id"])
    h = auth(athlete)
    for g in (gym, other_gym, gym):  # idempotente
        assert (await client.put(f"/api/v1/gyms/{g['id']}/favorite", headers=h)).status_code == 204
    favs = (await client.get("/api/v1/me/favorites", headers=h)).json()
    assert [f["gym"]["name"] for f in favs] == ["Sem treinos", "Academia Copacabana"]
    assert favs[0]["next_occurrence"] is None
    assert favs[1]["next_occurrence"]["title"] == "Open Mat de Jiu-Jitsu"
    await client.delete(f"/api/v1/gyms/{other_gym['id']}/favorite", headers=h)
    assert len((await client.get("/api/v1/me/favorites", headers=h)).json()) == 1
    assert (
        await client.put(f"/api/v1/gyms/{gym['id']}/favorite", headers=auth(gym_owner))
    ).status_code == 403


async def test_report_and_block(client, gym_owner):
    a = await athlete_with_profile(client, "a@example.com", "Atleta A")
    b = await athlete_with_profile(client, "b@example.com", "Atleta B")
    gym = await create_gym(client, gym_owner)
    ev = await create_event(client, gym_owner, gym["id"])
    occ_id = ev["upcoming_occurrences"][0]["id"]
    await client.post(f"/api/v1/occurrences/{occ_id}/attendance", headers=auth(b), json={})
    await client.post(f"/api/v1/occurrences/{occ_id}/attendance", headers=auth(a), json={})

    async def names(tokens):
        r = await client.get(f"/api/v1/occurrences/{occ_id}/attendees", headers=auth(tokens))
        return sorted(x["full_name"] for x in r.json())

    r = await client.post(
        "/api/v1/reports",
        headers=auth(a),
        json={"target_type": "user", "target_id": b["user"]["id"], "reason": "Ofensivo"},
    )
    assert r.status_code == 201 and r.json()["status"] == "open"

    assert await names(a) == ["Atleta A", "Atleta B"]
    assert (
        await client.post("/api/v1/me/blocks", headers=auth(a), json={"user_id": b["user"]["id"]})
    ).status_code == 204
    assert await names(a) == ["Atleta A"]
    # o bloqueio vale para os dois lados
    assert await names(b) == ["Atleta B"]
    assert [
        (x["user_id"], x["name"])
        for x in (await client.get("/api/v1/me/blocks", headers=auth(a))).json()
    ] == [(b["user"]["id"], "Atleta B")]
    assert (
        await client.post("/api/v1/me/blocks", headers=auth(a), json={"user_id": a["user"]["id"]})
    ).status_code == 422

    await client.delete(f"/api/v1/me/blocks/{b['user']['id']}", headers=auth(a))
    assert await names(a) == ["Atleta A", "Atleta B"]

    # academia que bloqueou o atleta: ele não consegue participar
    c = await athlete_with_profile(client, "c@example.com", "Atleta C")
    await client.post(
        "/api/v1/me/blocks", headers=auth(gym_owner), json={"user_id": c["user"]["id"]}
    )
    r = await client.post(f"/api/v1/occurrences/{occ_id}/attendance", headers=auth(c), json={})
    assert r.status_code == 403


async def test_delete_athlete_account_frees_spot(client, gym_owner, db):
    athlete = await athlete_with_profile(client)
    await upload_image(client, athlete, purpose="avatar")
    gym = await create_gym(client, gym_owner)
    ev = await create_event(client, gym_owner, gym["id"])
    occ_id = ev["upcoming_occurrences"][0]["id"]
    await client.post(f"/api/v1/occurrences/{occ_id}/attendance", headers=auth(athlete), json={})

    r = await client.post("/api/v1/me/delete", headers=auth(athlete), json={"password": "errada"})
    assert r.status_code == 403
    r = await client.post(
        "/api/v1/me/delete", headers=auth(athlete), json={"password": "senha-forte-123"}
    )
    assert r.status_code == 204
    assert (await client.get("/api/v1/me", headers=auth(athlete))).status_code == 401
    detail = (await client.get(f"/api/v1/occurrences/{occ_id}", headers=auth(gym_owner))).json()
    assert detail["confirmed_count"] == 0
    assert await db.scalar(select(func.count()).select_from(MediaAsset)) == 0


async def test_delete_gym_account_cascades(client, gym_owner, db):
    gym = await create_gym(client, gym_owner)
    await create_event(client, gym_owner, gym["id"], recurrence={"by_weekday": ["SA"]})
    other = await register(client, "fica@example.com", "gym")
    r = await client.post(
        "/api/v1/me/delete", headers=auth(gym_owner), json={"password": "senha-forte-123"}
    )
    assert r.status_code == 204
    # Sobra só a academia criada no cadastro da outra conta
    assert await db.scalar(select(func.count()).select_from(Gym)) == 1
    assert await db.scalar(select(func.count()).select_from(Event)) == 0
    assert await db.scalar(select(func.count()).select_from(User)) == 1
    assert other
