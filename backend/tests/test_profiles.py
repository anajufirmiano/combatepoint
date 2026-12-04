from tests.conftest import (
    COPACABANA,
    IPANEMA,
    SAO_PAULO,
    auth,
    create_event,
    create_gym,
    register,
)

ATHLETE_PROFILE = {
    "full_name": "Ana Júlia",
    "birth_date": "1994-03-10",
    "sex": "female",
    "city": "Rio de Janeiro",
    "neighborhood": "Botafogo",
    "home_location": COPACABANA,
    "approx_weight_kg": "64.5",
    "modalities": [
        {"modality_id": 1, "rank_id": 2, "experience_months": 36},  # BJJ faixa azul
        {"modality_id": 4, "experience_months": 18},  # Wrestling (sem graduação)
    ],
}


async def test_catalog(client, athlete):
    mods = (await client.get("/api/v1/catalog/modalities")).json()
    assert [m["slug"] for m in mods] == [
        "bjj",
        "luta_livre",
        "judo",
        "wrestling",
        "muay_thai",
        "boxing",
        "taekwondo",
        "mma",
    ]
    assert [r["name"] for r in mods[0]["ranks"]][:2] == ["Branca", "Cinza"]
    equipment = (await client.get("/api/v1/catalog/equipment")).json()
    assert {"luva_16oz", "caneleira", "protetor_bucal", "capacete"} <= {
        e["slug"] for e in equipment
    }


async def test_athlete_profile_upsert_and_completion(client, athlete):
    r = await client.put("/api/v1/me/athlete-profile", headers=auth(athlete), json=ATHLETE_PROFILE)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["modalities"][0]["rank"]["name"] == "Azul"
    assert body["approx_weight_kg"] == "64.5"
    assert body["home_location"] == COPACABANA

    me = (await client.get("/api/v1/me", headers=auth(athlete))).json()
    assert me["profile_completed"] is True

    # update substitui as modalidades
    payload = {**ATHLETE_PROFILE, "modalities": [{"modality_id": 4, "experience_months": 6}]}
    r = await client.put("/api/v1/me/athlete-profile", headers=auth(athlete), json=payload)
    assert [m["modality"]["slug"] for m in r.json()["modalities"]] == ["wrestling"]


async def test_rank_must_belong_to_modality(client, athlete):
    payload = {
        **ATHLETE_PROFILE,
        "modalities": [{"modality_id": 3, "rank_id": 2}],
    }  # faixa do BJJ no judô
    r = await client.put("/api/v1/me/athlete-profile", headers=auth(athlete), json=payload)
    assert r.status_code == 422


async def test_rank_or_experience_required(client, athlete):
    payload = {**ATHLETE_PROFILE, "modalities": [{"modality_id": 1}]}
    r = await client.put("/api/v1/me/athlete-profile", headers=auth(athlete), json=payload)
    assert r.status_code == 422


async def test_weight_visible_only_to_self_and_host_gym(client, athlete, gym_owner):
    await client.put("/api/v1/me/athlete-profile", headers=auth(athlete), json=ATHLETE_PROFILE)
    other = await register(client, "outro@example.com", "athlete")
    athlete_id = athlete["user"]["id"]

    seen_by_athlete = (
        await client.get(f"/api/v1/athletes/{athlete_id}", headers=auth(other))
    ).json()
    seen_by_gym = (
        await client.get(f"/api/v1/athletes/{athlete_id}", headers=auth(gym_owner))
    ).json()
    assert seen_by_athlete["approx_weight_kg"] is None
    assert seen_by_athlete["home_location"] is None
    # Qualquer conta pode ser "academia": sem relação com o atleta, não vê peso/idade
    assert seen_by_gym["approx_weight_kg"] is None and seen_by_gym["age"] is None

    gym = await create_gym(client, gym_owner)
    event = await create_event(client, gym_owner, gym["id"])
    occ_id = event["upcoming_occurrences"][0]["id"]
    r = await client.post(
        f"/api/v1/occurrences/{occ_id}/attendance", headers=auth(athlete), json={}
    )
    assert r.status_code == 201, r.text
    seen_by_host = (
        await client.get(f"/api/v1/athletes/{athlete_id}", headers=auth(gym_owner))
    ).json()
    assert seen_by_host["approx_weight_kg"] == "64.5" and seen_by_host["age"] is not None


async def test_role_enforcement(client, athlete, gym_owner):
    r = await client.put(
        "/api/v1/me/athlete-profile", headers=auth(gym_owner), json=ATHLETE_PROFILE
    )
    assert r.status_code == 403
    r = await client.post(
        "/api/v1/gyms",
        headers=auth(athlete),
        json={
            "name": "X",
            "city": "Rio",
            "state": "RJ",
            "location": COPACABANA,
            "modality_ids": [1],
        },
    )
    assert r.status_code == 403


async def test_gym_create_update_and_ownership(client, gym_owner):
    gym = await create_gym(client, gym_owner)
    assert gym["slug"] == "academia-copacabana"
    assert gym["state"] == "RJ"
    assert gym["location"] == COPACABANA
    assert [m["slug"] for m in gym["modalities"]] == ["bjj", "muay_thai"]

    me = (await client.get("/api/v1/me", headers=auth(gym_owner))).json()
    assert me["profile_completed"] is True

    r = await client.patch(
        f"/api/v1/gyms/{gym['id']}",
        headers=auth(gym_owner),
        json={"location": IPANEMA, "modality_ids": [1, 2, 8], "instagram": "@academia"},
    )
    assert r.status_code == 200
    assert r.json()["location"] == IPANEMA
    assert len(r.json()["modalities"]) == 3

    intruder = await register(client, "intruso@example.com", "gym")
    r = await client.patch(
        f"/api/v1/gyms/{gym['id']}", headers=auth(intruder), json={"name": "Hack"}
    )
    assert r.status_code == 403

    # slug único mesmo com nome repetido
    other = await create_gym(client, intruder)
    assert other["slug"].startswith("academia-copacabana-")


async def test_gyms_nearby_orders_by_distance(client, gym_owner, athlete):
    await create_gym(client, gym_owner, name="Copa Fight", location=COPACABANA)
    await create_gym(
        client, gym_owner, name="Ipanema Grappling", location=IPANEMA, modality_ids=[1]
    )
    await create_gym(client, gym_owner, name="Paulista MMA", location=SAO_PAULO)

    params = {"lat": COPACABANA["lat"], "lng": COPACABANA["lng"], "radius_km": 10}
    r = await client.get("/api/v1/gyms/nearby", params=params, headers=auth(athlete))
    names = [g["name"] for g in r.json()]
    assert names == ["Copa Fight", "Ipanema Grappling"]
    assert r.json()[0]["distance_m"] < 1
    assert 2500 < r.json()[1]["distance_m"] < 3500

    r = await client.get(
        "/api/v1/gyms/nearby", params={**params, "modality_id": 5}, headers=auth(athlete)
    )
    assert [g["name"] for g in r.json()] == ["Copa Fight"]

    r = await client.get(
        "/api/v1/gyms/nearby", params={**params, "q": "ipa"}, headers=auth(athlete)
    )
    assert [g["name"] for g in r.json()] == ["Ipanema Grappling"]
