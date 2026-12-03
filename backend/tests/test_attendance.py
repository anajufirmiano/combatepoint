import asyncio

from tests.conftest import (
    COPACABANA,
    athlete_with_profile,
    auth,
    create_event,
    create_gym,
    register,
    start_now,
)


async def _setup(client, gym_owner, **event_kwargs):
    gym = await create_gym(client, gym_owner)
    ev = await create_event(client, gym_owner, gym["id"], **event_kwargs)
    return gym, ev, ev["upcoming_occurrences"][0]["id"]


async def test_open_training_confirms_immediately(client, gym_owner):
    athlete = await athlete_with_profile(client)
    _, _, occ_id = await _setup(client, gym_owner)
    r = await client.post(
        f"/api/v1/occurrences/{occ_id}/attendance", headers=auth(athlete), json={}
    )
    assert r.status_code == 201, r.text
    assert r.json()["status"] == "confirmed"

    detail = (await client.get(f"/api/v1/occurrences/{occ_id}", headers=auth(athlete))).json()
    assert detail["confirmed_count"] == 1

    # repetir é conflito; cancelar libera a vaga; confirmar de novo funciona
    r = await client.post(
        f"/api/v1/occurrences/{occ_id}/attendance", headers=auth(athlete), json={}
    )
    assert r.status_code == 409
    r = await client.delete(f"/api/v1/occurrences/{occ_id}/attendance", headers=auth(athlete))
    assert r.json()["status"] == "cancelled_by_athlete"
    detail = (await client.get(f"/api/v1/occurrences/{occ_id}", headers=auth(athlete))).json()
    assert detail["confirmed_count"] == 0
    r = await client.post(
        f"/api/v1/occurrences/{occ_id}/attendance", headers=auth(athlete), json={}
    )
    assert r.json()["status"] == "confirmed"


async def test_profile_required_and_gym_cannot_attend(client, gym_owner, db):
    from sqlalchemy import delete

    from app.models import AthleteProfile

    _, _, occ_id = await _setup(client, gym_owner)
    bare = await register(client, "semperfil@example.com", "athlete")
    # conta antiga, de antes do perfil nascer no cadastro
    me = (await client.get("/api/v1/me", headers=auth(bare))).json()
    await db.execute(delete(AthleteProfile).where(AthleteProfile.user_id == me["id"]))
    await db.commit()
    r = await client.post(f"/api/v1/occurrences/{occ_id}/attendance", headers=auth(bare), json={})
    assert r.status_code == 409
    r = await client.post(
        f"/api/v1/occurrences/{occ_id}/attendance", headers=auth(gym_owner), json={}
    )
    assert r.status_code == 403


async def test_required_equipment_must_be_acknowledged(client, gym_owner):
    athlete = await athlete_with_profile(client)
    _, _, occ_id = await _setup(
        client, gym_owner, equipment=[{"equipment_id": 2}, {"equipment_id": 6}]
    )
    url = f"/api/v1/occurrences/{occ_id}/attendance"
    assert (await client.post(url, headers=auth(athlete), json={})).status_code == 422
    r = await client.post(url, headers=auth(athlete), json={"equipment_ack": True})
    assert r.status_code == 201 and r.json()["equipment_ack"] is True


async def test_approval_flow_with_notifications(client, gym_owner):
    athlete = await athlete_with_profile(client, name="Joana Faixa Roxa")
    _, _, occ_id = await _setup(client, gym_owner, access_mode="approval_required")

    r = await client.post(
        f"/api/v1/occurrences/{occ_id}/attendance",
        headers=auth(athlete),
        json={"message": "Faixa roxa, 77 kg, equipe Alfa"},
    )
    assert r.json()["status"] == "pending"
    att_id = r.json()["id"]

    # academia recebe a solicitação na caixa de entrada
    inbox = (await client.get("/api/v1/me/notifications", headers=auth(gym_owner))).json()
    assert inbox["unread_count"] == 1
    assert inbox["items"][0]["type"] == "attendance_requested"
    assert "Joana" in inbox["items"][0]["title"]

    # lista: academia vê pendente com peso e mensagem; atleta comum não vê pendentes
    owner_view = (
        await client.get(f"/api/v1/occurrences/{occ_id}/attendees", headers=auth(gym_owner))
    ).json()
    assert owner_view[0]["status"] == "pending"
    assert owner_view[0]["approx_weight_kg"] == "77.0"
    assert owner_view[0]["message"] == "Faixa roxa, 77 kg, equipe Alfa"
    other = await athlete_with_profile(client, "outro@example.com")
    assert (
        await client.get(f"/api/v1/occurrences/{occ_id}/attendees", headers=auth(other))
    ).json() == []

    # outro dono não aprova
    intruder = await register(client, "intrusa@example.com", "gym")
    assert (
        await client.post(f"/api/v1/attendances/{att_id}/approve", headers=auth(intruder))
    ).status_code == 403

    r = await client.post(f"/api/v1/attendances/{att_id}/approve", headers=auth(gym_owner))
    assert r.json()["status"] == "confirmed"
    public = (
        await client.get(f"/api/v1/occurrences/{occ_id}/attendees", headers=auth(other))
    ).json()
    assert [a["full_name"] for a in public] == ["Joana Faixa Roxa"]
    assert public[0]["approx_weight_kg"] is None and public[0]["message"] is None
    assert public[0]["modalities"][0]["rank"]["name"] == "Roxa"

    inbox = (await client.get("/api/v1/me/notifications", headers=auth(athlete))).json()
    assert inbox["items"][0]["type"] == "attendance_approved"
    assert inbox["items"][0]["data"]["occurrence_id"] == occ_id


async def test_reject_and_remove(client, gym_owner):
    a1 = await athlete_with_profile(client, "a1@example.com")
    a2 = await athlete_with_profile(client, "a2@example.com")
    _, _, occ_id = await _setup(client, gym_owner, access_mode="approval_required")
    url = f"/api/v1/occurrences/{occ_id}/attendance"
    att1 = (await client.post(url, headers=auth(a1), json={})).json()["id"]
    att2 = (await client.post(url, headers=auth(a2), json={})).json()["id"]

    r = await client.post(
        f"/api/v1/attendances/{att1}/reject",
        headers=auth(gym_owner),
        json={"reason": "Treino só para faixas marrons e pretas"},
    )
    assert r.json()["status"] == "rejected"
    assert (await client.post(url, headers=auth(a1), json={})).status_code == 409

    await client.post(f"/api/v1/attendances/{att2}/approve", headers=auth(gym_owner))
    r = await client.post(f"/api/v1/attendances/{att2}/remove", headers=auth(gym_owner), json={})
    assert r.json()["status"] == "removed_by_gym"
    detail = (await client.get(f"/api/v1/occurrences/{occ_id}", headers=auth(a1))).json()
    assert detail["confirmed_count"] == 0


async def test_capacity_is_enforced_under_concurrency(client, gym_owner):
    _, _, occ_id = await _setup(client, gym_owner, capacity=2)
    athletes = [await athlete_with_profile(client, f"c{i}@example.com") for i in range(5)]
    url = f"/api/v1/occurrences/{occ_id}/attendance"
    results = await asyncio.gather(*[client.post(url, headers=auth(a), json={}) for a in athletes])
    codes = sorted(r.status_code for r in results)
    assert codes == [201, 201, 409, 409, 409]
    detail = (await client.get(f"/api/v1/occurrences/{occ_id}", headers=auth(athletes[0]))).json()
    assert detail["confirmed_count"] == 2


async def test_approval_respects_capacity(client, gym_owner):
    _, _, occ_id = await _setup(client, gym_owner, capacity=1, access_mode="approval_required")
    a1 = await athlete_with_profile(client, "a1@example.com")
    a2 = await athlete_with_profile(client, "a2@example.com")
    url = f"/api/v1/occurrences/{occ_id}/attendance"
    att1 = (await client.post(url, headers=auth(a1), json={})).json()["id"]
    att2 = (await client.post(url, headers=auth(a2), json={})).json()["id"]
    assert (
        await client.post(f"/api/v1/attendances/{att1}/approve", headers=auth(gym_owner))
    ).status_code == 200
    assert (
        await client.post(f"/api/v1/attendances/{att2}/approve", headers=auth(gym_owner))
    ).status_code == 409


async def test_gps_and_qr_check_in(client, gym_owner, db):
    a1 = await athlete_with_profile(client, "gps@example.com")
    a2 = await athlete_with_profile(client, "qr@example.com")
    _, _, occ_id = await _setup(client, gym_owner)
    for a in (a1, a2):
        await client.post(f"/api/v1/occurrences/{occ_id}/attendance", headers=auth(a), json={})
    url = f"/api/v1/occurrences/{occ_id}/check-in"

    # antes da janela abrir
    r = await client.post(url, headers=auth(a1), json={"method": "gps", "location": COPACABANA})
    assert r.status_code == 409 and "ainda não abriu" in r.json()["detail"]

    await start_now(db, occ_id)
    far = {"lat": COPACABANA["lat"] + 0.01, "lng": COPACABANA["lng"]}  # ~1,1 km
    r = await client.post(url, headers=auth(a1), json={"method": "gps", "location": far})
    assert r.status_code == 422
    near = {"lat": COPACABANA["lat"] + 0.001, "lng": COPACABANA["lng"]}  # ~110 m
    r = await client.post(url, headers=auth(a1), json={"method": "gps", "location": near})
    assert r.status_code == 200 and r.json()["checkin_method"] == "gps"
    assert (
        await client.post(url, headers=auth(a1), json={"method": "gps", "location": near})
    ).status_code == 409

    # depois do check-in não dá para cancelar a presença
    assert (
        await client.delete(f"/api/v1/occurrences/{occ_id}/attendance", headers=auth(a1))
    ).status_code == 409

    code = (
        await client.get(f"/api/v1/occurrences/{occ_id}/checkin-code", headers=auth(gym_owner))
    ).json()
    assert code["qr_payload"].startswith(f"combatspot://checkin/{occ_id}")
    assert (
        await client.post(url, headers=auth(a2), json={"method": "qr_code", "code": "errado"})
    ).status_code == 422
    r = await client.post(url, headers=auth(a2), json={"method": "qr_code", "code": code["code"]})
    assert r.json()["checkin_method"] == "qr_code"

    # atleta não vê o código
    assert (
        await client.get(f"/api/v1/occurrences/{occ_id}/checkin-code", headers=auth(a1))
    ).status_code == 403


async def test_manual_check_in_and_unconfirmed(client, gym_owner, db):
    a1 = await athlete_with_profile(client)
    _, _, occ_id = await _setup(client, gym_owner)
    r = await client.post(
        f"/api/v1/occurrences/{occ_id}/check-in",
        headers=auth(a1),
        json={"method": "gps", "location": COPACABANA},
    )
    assert r.status_code == 409  # não confirmou presença
    att = (
        await client.post(f"/api/v1/occurrences/{occ_id}/attendance", headers=auth(a1), json={})
    ).json()
    await start_now(db, occ_id)
    r = await client.post(f"/api/v1/attendances/{att['id']}/check-in", headers=auth(gym_owner))
    assert r.json()["checkin_method"] == "manual"


async def test_my_attendances(client, gym_owner):
    athlete = await athlete_with_profile(client)
    _, _, occ_id = await _setup(client, gym_owner)
    await client.post(f"/api/v1/occurrences/{occ_id}/attendance", headers=auth(athlete), json={})
    r = await client.get("/api/v1/me/attendances", headers=auth(athlete))
    assert [a["occurrence"]["id"] for a in r.json()] == [occ_id]
    assert r.json()[0]["occurrence"]["title"] == "Open Mat de Jiu-Jitsu"
    assert (
        await client.get("/api/v1/me/attendances?scope=past", headers=auth(athlete))
    ).json() == []


async def test_cancelled_occurrence_notifies_attendees(client, gym_owner):
    athlete = await athlete_with_profile(client)
    _, _, occ_id = await _setup(client, gym_owner)
    await client.post(f"/api/v1/occurrences/{occ_id}/attendance", headers=auth(athlete), json={})
    await client.post(
        f"/api/v1/occurrences/{occ_id}/cancel", headers=auth(gym_owner), json={"reason": "Chuva"}
    )
    inbox = (await client.get("/api/v1/me/notifications", headers=auth(athlete))).json()
    assert inbox["items"][0]["type"] == "occurrence_cancelled"
    assert "Chuva" in inbox["items"][0]["body"]
    r = await client.post(
        f"/api/v1/occurrences/{occ_id}/attendance", headers=auth(athlete), json={}
    )
    assert r.status_code == 409
