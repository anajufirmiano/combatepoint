from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select

from app.models import Event, EventOccurrence
from app.services import events as events_service
from tests.conftest import auth, create_event, create_gym, next_weekday, register

SP = ZoneInfo("America/Sao_Paulo")


async def _occurrences(client, owner, event_id):
    r = await client.get(f"/api/v1/events/{event_id}", headers=auth(owner))
    return r.json()["upcoming_occurrences"]


async def test_create_recurring_event_materializes_saturdays(client, gym_owner, db):
    gym = await create_gym(client, gym_owner)
    ev = await create_event(
        client,
        gym_owner,
        gym["id"],
        recurrence={"by_weekday": ["SA"]},
        equipment=[
            {"equipment_id": 6, "is_required": True},
            {"equipment_id": 7, "is_required": False},
        ],
        safety_notes="Sparring a 50%, sem quedas de alto impacto.",
    )
    assert ev["status"] == "published"
    assert ev["recurrence"] == {
        "freq": "weekly",
        "interval": 1,
        "by_weekday": ["SA"],
        "until": None,
    }
    assert ev["start_time"] == "15:00:00"
    assert ev["location"] == gym["location"]  # herdou o pin da academia
    assert [e["item"]["slug"] for e in ev["equipment"]] == ["protetor_bucal", "capacete"]

    count = await db.scalar(
        select(func.count())
        .select_from(EventOccurrence)
        .where(EventOccurrence.event_id == ev["id"])
    )
    assert 8 <= count <= 9  # janela de 60 dias
    for occ in ev["upcoming_occurrences"]:
        from datetime import datetime

        local = datetime.fromisoformat(occ["starts_at"]).astimezone(SP)
        assert local.weekday() == 5 and local.hour == 15


async def test_single_event_and_past_date_rejected(client, gym_owner):
    gym = await create_gym(client, gym_owner)
    ev = await create_event(client, gym_owner, gym["id"])
    assert ev["recurrence"] is None
    assert len(ev["upcoming_occurrences"]) == 1

    r = await client.post(
        f"/api/v1/gyms/{gym['id']}/events",
        headers=auth(gym_owner),
        json={
            "title": "Treino no passado",
            "training_type": "open_sparring",
            "modality_ids": [5],
            "start_date": (date.today() - timedelta(days=2)).isoformat(),
            "start_time": "10:00",
            "duration_minutes": 60,
        },
    )
    assert r.status_code == 422


async def test_price_validation(client, gym_owner):
    gym = await create_gym(client, gym_owner)
    base = {
        "title": "Sparring Aberto",
        "training_type": "open_sparring",
        "modality_ids": [5],
        "start_date": next_weekday(2).isoformat(),
        "start_time": "19:00",
        "duration_minutes": 90,
    }
    url = f"/api/v1/gyms/{gym['id']}/events"
    r = await client.post(url, headers=auth(gym_owner), json={**base, "price_type": "day_use"})
    assert r.status_code == 422
    r = await client.post(
        url, headers=auth(gym_owner), json={**base, "price_type": "day_use", "price_cents": 5000}
    )
    assert r.status_code == 201 and r.json()["price_cents"] == 5000


async def test_draft_hidden_from_others_until_published(client, gym_owner, athlete):
    gym = await create_gym(client, gym_owner)
    ev = await create_event(client, gym_owner, gym["id"], publish=False)
    assert ev["status"] == "draft" and ev["upcoming_occurrences"] == []

    assert (
        await client.get(f"/api/v1/events/{ev['id']}", headers=auth(athlete))
    ).status_code == 404
    listed = (await client.get(f"/api/v1/gyms/{gym['id']}/events", headers=auth(athlete))).json()
    assert listed == []

    r = await client.post(f"/api/v1/events/{ev['id']}/publish", headers=auth(gym_owner))
    assert r.status_code == 200 and len(r.json()["upcoming_occurrences"]) == 1
    assert (
        await client.get(f"/api/v1/events/{ev['id']}", headers=auth(athlete))
    ).status_code == 200
    # publicar de novo é conflito
    r = await client.post(f"/api/v1/events/{ev['id']}/publish", headers=auth(gym_owner))
    assert r.status_code == 409


async def test_only_owner_manages_event(client, gym_owner):
    gym = await create_gym(client, gym_owner)
    ev = await create_event(client, gym_owner, gym["id"])
    other = await register(client, "outra@example.com", "gym")
    r = await client.patch(
        f"/api/v1/events/{ev['id']}", headers=auth(other), json={"title": "X" * 5}
    )
    assert r.status_code == 403
    r = await client.post(f"/api/v1/gyms/{gym['id']}/events", headers=auth(other), json={})
    assert r.status_code in (403, 422)


async def test_change_schedule_regenerates_future_dates(client, gym_owner):
    gym = await create_gym(client, gym_owner)
    ev = await create_event(client, gym_owner, gym["id"], recurrence={"by_weekday": ["SA"]})

    r = await client.patch(
        f"/api/v1/events/{ev['id']}",
        headers=auth(gym_owner),
        json={"recurrence": {"by_weekday": ["TU", "TH"]}, "start_time": "19:30"},
    )
    assert r.status_code == 200, r.text
    from datetime import datetime

    occs = r.json()["upcoming_occurrences"]
    weekdays = {datetime.fromisoformat(o["starts_at"]).astimezone(SP).weekday() for o in occs}
    hours = {datetime.fromisoformat(o["starts_at"]).astimezone(SP).strftime("%H:%M") for o in occs}
    assert weekdays <= {1, 3, 5}  # o 1º sábado (dtstart) pode continuar como início da série
    assert {1, 3} <= weekdays
    assert hours == {"19:30"}

    # remover a recorrência vira evento único
    r = await client.patch(
        f"/api/v1/events/{ev['id']}", headers=auth(gym_owner), json={"clear_recurrence": True}
    )
    assert r.json()["recurrence"] is None
    assert len(r.json()["upcoming_occurrences"]) == 1


async def test_edit_series_that_already_started(client, gym_owner):
    """A série em andamento devolve a primeira data (passada) e segue editável."""
    gym = await create_gym(client, gym_owner)
    start = next_weekday(5) - timedelta(days=21)
    ev = await create_event(
        client,
        gym_owner,
        gym["id"],
        start_date=start.isoformat(),
        recurrence={"by_weekday": ["SA"]},
        price_type="day_use",
        price_cents=2500,
    )
    url = f"/api/v1/events/{ev['id']}"
    assert ev["start_date"] == start.isoformat()
    ids = [o["id"] for o in ev["upcoming_occurrences"]]

    # preço e vagas: as datas já criadas não mudam
    r = await client.patch(url, headers=auth(gym_owner), json={"price_cents": 3000, "capacity": 30})
    assert r.status_code == 200, r.text
    assert (r.json()["price_cents"], r.json()["capacity"]) == (3000, 30)
    assert [o["id"] for o in r.json()["upcoming_occurrences"]] == ids

    # horário: mantém o início da série e só recria datas futuras
    r = await client.patch(
        url,
        headers=auth(gym_owner),
        json={
            "start_date": start.isoformat(),
            "start_time": "16:30",
            "duration_minutes": 120,
            "recurrence": {"by_weekday": ["SA"]},
        },
    )
    assert r.status_code == 200, r.text
    assert r.json()["start_date"] == start.isoformat()
    starts = [
        datetime.fromisoformat(o["starts_at"]).astimezone(SP)
        for o in r.json()["upcoming_occurrences"]
    ]
    assert starts and all(s > datetime.now(SP) for s in starts)
    assert {(s.weekday(), s.strftime("%H:%M")) for s in starts} == {(5, "16:30")}


async def test_location_change_propagates_to_future_occurrences(client, gym_owner, athlete):
    gym = await create_gym(client, gym_owner)
    ev = await create_event(client, gym_owner, gym["id"], recurrence={"by_weekday": ["SA"]})
    new_place = {"lat": -22.9068, "lng": -43.1729}
    r = await client.patch(
        f"/api/v1/events/{ev['id']}",
        headers=auth(gym_owner),
        json={"location": new_place, "address_override": "Ginásio do Centro"},
    )
    assert r.json()["location"] == new_place
    occ_id = r.json()["upcoming_occurrences"][0]["id"]
    detail = (await client.get(f"/api/v1/occurrences/{occ_id}", headers=auth(athlete))).json()
    assert detail["location"] == new_place
    assert detail["address"] == "Ginásio do Centro"


async def test_cancel_and_reschedule_single_date_survive_materialization(client, gym_owner, db):
    gym = await create_gym(client, gym_owner)
    ev = await create_event(client, gym_owner, gym["id"], recurrence={"by_weekday": ["SA"]})
    first, second = ev["upcoming_occurrences"][:2]

    r = await client.post(
        f"/api/v1/occurrences/{first['id']}/cancel",
        headers=auth(gym_owner),
        json={"reason": "Feriado"},
    )
    assert r.status_code == 200 and r.json()["status"] == "cancelled"

    sunday = (date.fromisoformat(second["starts_at"][:10]) + timedelta(days=1)).isoformat()
    r = await client.patch(
        f"/api/v1/occurrences/{second['id']}",
        headers=auth(gym_owner),
        json={"start_date": sunday, "start_time": "10:00"},
    )
    assert r.status_code == 200 and r.json()["is_exception"] is True

    before = await db.scalar(select(func.count()).select_from(EventOccurrence))
    event = await db.get(Event, ev["id"])
    assert await events_service.materialize(db, event) == 0  # nada é recriado
    await db.commit()
    after = await db.scalar(select(func.count()).select_from(EventOccurrence))
    assert before == after


async def test_cancel_event_cancels_future_dates(client, gym_owner, athlete):
    gym = await create_gym(client, gym_owner)
    ev = await create_event(client, gym_owner, gym["id"], recurrence={"by_weekday": ["SA"]})
    r = await client.post(f"/api/v1/events/{ev['id']}/cancel", headers=auth(gym_owner))
    assert r.json()["status"] == "cancelled"
    assert {o["status"] for o in r.json()["upcoming_occurrences"]} == {"cancelled"}
    r = await client.patch(
        f"/api/v1/events/{ev['id']}", headers=auth(gym_owner), json={"title": "Volta"}
    )
    assert r.status_code == 409


async def test_recurrence_until_limits_dates(client, gym_owner):
    gym = await create_gym(client, gym_owner)
    start = next_weekday(5)
    ev = await create_event(
        client,
        gym_owner,
        gym["id"],
        start_date=start.isoformat(),
        recurrence={"by_weekday": ["SA"], "until": (start + timedelta(days=14)).isoformat()},
    )
    assert len(ev["upcoming_occurrences"]) == 3


async def test_materialize_all_job_is_idempotent(client, gym_owner, sessionmaker_):
    gym = await create_gym(client, gym_owner)
    await create_event(client, gym_owner, gym["id"], recurrence={"by_weekday": ["SA", "WE"]})
    async with sessionmaker_() as s:
        assert await events_service.materialize_all(s) == 0
