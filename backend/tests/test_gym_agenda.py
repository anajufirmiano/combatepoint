from tests.conftest import athlete_with_profile, auth, create_event, create_gym, register


async def test_gym_agenda_counts_pending_and_is_owner_only(client, gym_owner):
    gym = await create_gym(client, gym_owner)
    ev = await create_event(client, gym_owner, gym["id"], access_mode="approval_required")
    occ_id = ev["upcoming_occurrences"][0]["id"]
    # rascunho não aparece
    await create_event(client, gym_owner, gym["id"], title="Rascunho", publish=False)

    a1 = await athlete_with_profile(client, "a1@example.com", "Um")
    a2 = await athlete_with_profile(client, "a2@example.com", "Dois")
    for a in (a1, a2):
        r = await client.post(f"/api/v1/occurrences/{occ_id}/attendance", headers=auth(a), json={})
        assert r.json()["status"] == "pending"

    r = await client.get("/api/v1/me/gym-agenda", headers=auth(gym_owner))
    assert r.status_code == 200, r.text
    items = r.json()
    assert [i["title"] for i in items] == ["Open Mat de Jiu-Jitsu"]
    assert items[0]["pending_count"] == 2
    assert items[0]["confirmed_count"] == 0

    # aprovar um: 1 pendente, 1 confirmado
    attendees = (
        await client.get(f"/api/v1/occurrences/{occ_id}/attendees", headers=auth(gym_owner))
    ).json()
    await client.post(
        f"/api/v1/attendances/{attendees[0]['attendance_id']}/approve", headers=auth(gym_owner)
    )
    item = (await client.get("/api/v1/me/gym-agenda", headers=auth(gym_owner))).json()[0]
    assert (item["pending_count"], item["confirmed_count"]) == (1, 1)

    # cancelada continua na agenda da academia, marcada
    await client.post(
        f"/api/v1/occurrences/{occ_id}/cancel", headers=auth(gym_owner), json={"reason": "Chuva"}
    )
    item = (await client.get("/api/v1/me/gym-agenda", headers=auth(gym_owner))).json()[0]
    assert item["status"] == "cancelled"

    # outra academia não vê; atleta não acessa
    other = await register(client, "outra@example.com", "gym")
    assert (await client.get("/api/v1/me/gym-agenda", headers=auth(other))).json() == []
    r = await client.get("/api/v1/me/gym-agenda", headers=auth(a1))
    assert r.status_code == 403
