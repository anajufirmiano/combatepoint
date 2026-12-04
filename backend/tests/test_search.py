from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from tests.conftest import (
    BARRA,
    COPACABANA,
    IPANEMA,
    SAO_PAULO,
    auth,
    create_event,
    create_gym,
    next_weekday,
)

SP = ZoneInfo("America/Sao_Paulo")
SEARCH = "/api/v1/occurrences/search"


async def _seed(client, owner):
    copa = await create_gym(
        client, owner, name="Copa Fight", location=COPACABANA, modality_ids=[1, 5]
    )
    ipa = await create_gym(
        client, owner, name="Ipanema Grappling", location=IPANEMA, modality_ids=[1, 2]
    )
    barra = await create_gym(client, owner, name="Barra MMA", location=BARRA, modality_ids=[8])
    sp = await create_gym(client, owner, name="Paulista Boxe", location=SAO_PAULO, modality_ids=[6])

    sat = next_weekday(5).isoformat()
    await create_event(
        client,
        owner,
        copa["id"],
        title="Open Mat BJJ",
        start_date=sat,
        start_time="15:00",
        recurrence={"by_weekday": ["SA"]},
    )
    await create_event(
        client,
        owner,
        copa["id"],
        title="Sparring Muay Thai",
        modality_ids=[5],
        training_type="open_sparring",
        start_date=sat,
        start_time="09:00",
        level="advanced",
        price_type="day_use",
        price_cents=4000,
        access_mode="approval_required",
        equipment=[{"equipment_id": 2}, {"equipment_id": 5}, {"equipment_id": 6}],
    )
    await create_event(
        client,
        owner,
        ipa["id"],
        title="Interclubes Luta Livre",
        modality_ids=[2],
        training_type="randori_interclub",
        start_date=sat,
        start_time="19:00",
    )
    await create_event(
        client,
        owner,
        barra["id"],
        title="Treino Conjunto MMA",
        modality_ids=[8],
        training_type="joint_training",
        start_date=sat,
        start_time="11:00",
    )
    await create_event(
        client,
        owner,
        sp["id"],
        title="Sparring Boxe SP",
        modality_ids=[6],
        training_type="open_sparring",
        start_date=sat,
        start_time="10:00",
    )
    return copa, ipa, barra, sp


def _near(radius_km=10, **extra):
    # Janela até o fim do sábado semeado: com "agora + 8 dias" o teste quebrava
    # às sextas-feiras, quando a recorrência semanal entrava duas vezes.
    end_of_saturday = datetime.combine(next_weekday(5) + timedelta(days=1), time(), SP)
    return {
        "lat": COPACABANA["lat"],
        "lng": COPACABANA["lng"],
        "radius_km": radius_km,
        "date_to": end_of_saturday.isoformat(),
        **extra,
    }


async def test_radius_filters_and_orders_by_time(client, gym_owner, athlete):
    await _seed(client, gym_owner)
    r = await client.get(SEARCH, params=_near(), headers=auth(athlete))
    assert r.status_code == 200, r.text
    titles = [o["title"] for o in r.json()]
    assert titles == ["Sparring Muay Thai", "Open Mat BJJ", "Interclubes Luta Livre"]
    first = r.json()[0]
    assert first["gym"]["name"] == "Copa Fight"
    assert first["distance_m"] < 1
    assert datetime.fromisoformat(first["starts_at"]).utcoffset() == timedelta(hours=-3)

    wide = await client.get(SEARCH, params=_near(radius_km=30), headers=auth(athlete))
    assert "Treino Conjunto MMA" in [o["title"] for o in wide.json()]
    assert "Sparring Boxe SP" not in [o["title"] for o in wide.json()]


async def test_filters(client, gym_owner, athlete):
    await _seed(client, gym_owner)
    h = auth(athlete)

    async def titles(**params):
        r = await client.get(SEARCH, params=_near(radius_km=30, **params), headers=h)
        assert r.status_code == 200, r.text
        return sorted(o["title"] for o in r.json())

    assert await titles(modality_ids=[2, 8]) == ["Interclubes Luta Livre", "Treino Conjunto MMA"]
    assert await titles(training_types=["open_sparring"]) == ["Sparring Muay Thai"]
    assert await titles(price_type="day_use") == ["Sparring Muay Thai"]
    assert await titles(access_mode="approval_required") == ["Sparring Muay Thai"]
    assert await titles(shift="morning") == ["Sparring Muay Thai", "Treino Conjunto MMA"]
    assert await titles(shift="evening") == ["Interclubes Luta Livre"]
    # nível: 'beginner' traz os 'all_levels' e exclui 'advanced'
    assert "Sparring Muay Thai" not in await titles(levels=["beginner"])


async def test_today_window(client, gym_owner, athlete):
    gym = await create_gym(client, gym_owner)
    tomorrow = (datetime.now(SP) + timedelta(days=1)).date()
    await create_event(
        client, gym_owner, gym["id"], title="Amanhã", start_date=tomorrow.isoformat()
    )
    today_start = datetime.now(SP).replace(hour=0, minute=0, second=0, microsecond=0)
    params = {
        **_near(),
        "date_from": today_start.isoformat(),
        "date_to": (today_start + timedelta(days=1)).isoformat(),
    }
    r = await client.get(SEARCH, params=params, headers=auth(athlete))
    assert r.json() == []
    params["date_to"] = (today_start + timedelta(days=2)).isoformat()
    r = await client.get(SEARCH, params=params, headers=auth(athlete))
    assert [o["title"] for o in r.json()] == ["Amanhã"]


async def test_map_groups_one_pin_per_gym(client, gym_owner, athlete):
    copa, ipa, *_ = await _seed(client, gym_owner)
    r = await client.get("/api/v1/occurrences/map", params=_near(), headers=auth(athlete))
    assert r.status_code == 200
    pins = {p["gym"]["name"]: p for p in r.json()}
    assert set(pins) == {"Copa Fight", "Ipanema Grappling"}
    listed = await client.get(SEARCH, params=_near(), headers=auth(athlete))
    copa_count = sum(1 for o in listed.json() if o["gym"]["name"] == "Copa Fight")
    assert pins["Copa Fight"]["occurrences_count"] == copa_count >= 2
    assert pins["Copa Fight"]["next_occurrence"]["title"] == "Sparring Muay Thai"


async def test_bbox_search(client, gym_owner, athlete):
    await _seed(client, gym_owner)
    # retângulo cobrindo só a zona oeste (Barra)
    bbox = "-43.45,-23.05,-43.30,-22.95"
    r = await client.get(SEARCH, params={"bbox": bbox}, headers=auth(athlete))
    assert [o["title"] for o in r.json()] == ["Treino Conjunto MMA"]
    assert r.json()[0]["distance_m"] is None


async def test_cancelled_and_draft_not_listed(client, gym_owner, athlete):
    gym = await create_gym(client, gym_owner)
    ev = await create_event(client, gym_owner, gym["id"], title="Cancelado")
    await create_event(client, gym_owner, gym["id"], title="Rascunho", publish=False)
    occ_id = ev["upcoming_occurrences"][0]["id"]
    await client.post(f"/api/v1/occurrences/{occ_id}/cancel", headers=auth(gym_owner), json={})
    r = await client.get(SEARCH, params=_near(), headers=auth(athlete))
    assert r.json() == []


async def test_occurrence_detail(client, gym_owner, athlete):
    copa, *_ = await _seed(client, gym_owner)
    r = await client.get(
        SEARCH, params=_near(training_types=["open_sparring"]), headers=auth(athlete)
    )
    occ_id = r.json()[0]["id"]
    d = await client.get(
        f"/api/v1/occurrences/{occ_id}",
        params={"lat": IPANEMA["lat"], "lng": IPANEMA["lng"]},
        headers=auth(athlete),
    )
    body = d.json()
    assert body["access_mode"] == "approval_required"
    assert [e["item"]["slug"] for e in body["equipment"]] == [
        "luva_16oz",
        "caneleira",
        "protetor_bucal",
    ]
    assert body["house_rules"] == "Proibido treinar sem protetor bucal."
    assert body["address"].startswith("Rua Barata Ribeiro, 100")
    assert 2500 < body["distance_m"] < 3500


async def test_search_validation(client, athlete):
    h = auth(athlete)
    assert (await client.get(SEARCH, headers=h)).status_code == 422
    assert (await client.get(SEARCH, params={"lat": -22.9}, headers=h)).status_code == 422
    assert (await client.get(SEARCH, params={"bbox": "1,2,3"}, headers=h)).status_code == 422
    assert (await client.get(SEARCH, params=_near(radius_km=500), headers=h)).status_code == 422
