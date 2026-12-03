import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select, update

from app.models import Attendance, EventOccurrence
from app.models.enums import AttendanceStatus, OccurrenceStatus
from app.services.ranking import month_start
from tests.conftest import (
    COPACABANA,
    IPANEMA,
    athlete_with_profile,
    auth,
    create_event,
    create_gym,
    register,
)

ATHLETES = "/api/v1/ranking/athletes"
GYMS = "/api/v1/ranking/gyms"


async def _past_occurrences(db, event_id, starts: list[datetime]) -> list[uuid.UUID]:
    """Move as próximas datas do evento para os horários dados (já realizadas)."""
    ids = list(
        await db.scalars(
            select(EventOccurrence.id)
            .where(EventOccurrence.event_id == uuid.UUID(event_id))
            .order_by(EventOccurrence.original_starts_at)
        )
    )
    assert len(ids) >= len(starts)
    for occ_id, start in zip(ids, starts, strict=False):
        await db.execute(
            update(EventOccurrence)
            .where(EventOccurrence.id == occ_id)
            .values(starts_at=start, ends_at=start + timedelta(hours=2))
        )
    await db.commit()
    return ids[: len(starts)]


async def _checkin(db, tokens, occ_id, *, at: datetime, checked=True, status=None):
    db.add(
        Attendance(
            occurrence_id=occ_id,
            athlete_id=uuid.UUID(tokens["user"]["id"]),
            status=status or AttendanceStatus.CONFIRMED,
            checked_in_at=at if checked else None,
        )
    )
    await db.commit()


async def _scenario(client, gym_owner, db):
    copa = await create_gym(client, gym_owner, name="Copa Fight", location=COPACABANA)
    ipa = await create_gym(client, gym_owner, name="Ipa Grappling", location=IPANEMA)
    ev_copa = await create_event(client, gym_owner, copa["id"], recurrence={"by_weekday": ["SA"]})
    ev_ipa = await create_event(client, gym_owner, ipa["id"], recurrence={"by_weekday": ["SA"]})

    now = datetime.now(UTC)
    if now - month_start(now) < timedelta(hours=4):
        pytest.skip("Mês acabou de virar: ainda não há treino realizado no mês")
    this_month = max(month_start(now) + timedelta(hours=1), now - timedelta(days=1))
    this_month = min(this_month, now - timedelta(hours=3))
    old = month_start(now) - timedelta(days=40)
    copa1, copa2, copa_old = await _past_occurrences(
        db, ev_copa["id"], [this_month, this_month + timedelta(minutes=1), old]
    )
    (ipa1,) = await _past_occurrences(db, ev_ipa["id"], [this_month])

    ana = await athlete_with_profile(client, "ana@example.com", name="Ana Lima")
    bia = await athlete_with_profile(client, "bia@example.com", name="Bia Souza")
    caio = await athlete_with_profile(client, "caio@example.com", name="Caio Reis")
    await client.put("/api/v1/me/home-gym", headers=auth(ana), json={"home_gym_id": copa["id"]})
    await client.put("/api/v1/me/home-gym", headers=auth(bia), json={"home_gym_name": "Equipe X"})

    # Ana: 2 check-ins no mês em 2 academias diferentes + 1 antigo
    await _checkin(db, ana, copa1, at=this_month)
    await _checkin(db, ana, ipa1, at=this_month)
    await _checkin(db, ana, copa_old, at=old)
    # Bia: 2 check-ins na mesma academia no mês
    await _checkin(db, bia, copa1, at=this_month)
    await _checkin(db, bia, copa2, at=this_month)
    # Caio: confirmou mas não fez check-in, e um check-in de presença cancelada
    await _checkin(db, caio, copa1, at=this_month, checked=False)
    await _checkin(db, caio, copa2, at=this_month, status=AttendanceStatus.CANCELLED_BY_ATHLETE)
    return copa, ipa, ana, bia, caio


async def test_athlete_ranking_points_month_and_all(client, gym_owner, db):
    _, _, ana, bia, caio = await _scenario(client, gym_owner, db)

    r = await client.get(ATHLETES, headers=auth(ana))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["period"] == "month"
    rows = [(e["position"], e["name"], e["points"], e["trainings"]) for e in body["entries"]]
    # Ana: 2×10 + 5 (2ª academia) = 25; Bia: 2×10 = 20; Caio não pontua
    assert rows == [(1, "Ana Lima", 25, 2), (2, "Bia Souza", 20, 2)]
    assert body["entries"][0]["home_gym_name"] == "Copa Fight"
    assert body["entries"][0]["distinct_gyms"] == 2
    assert body["entries"][1]["home_gym_name"] == "Equipe X"
    assert body["me"]["position"] == 1

    r = await client.get(ATHLETES, headers=auth(ana), params={"period": "all"})
    assert [(e["name"], e["points"]) for e in r.json()["entries"]] == [
        ("Ana Lima", 35),
        ("Bia Souza", 20),
    ]
    assert (await client.get(ATHLETES, headers=auth(caio))).json()["me"] is None
    assert (await client.get(ATHLETES, headers=auth(gym_owner))).json()["me"] is None


async def test_athlete_ranking_ties_share_position(client, gym_owner, db):
    copa = await create_gym(client, gym_owner, name="Copa Fight")
    ev = await create_event(client, gym_owner, copa["id"])
    start = datetime.now(UTC) - timedelta(hours=3)
    (occ,) = await _past_occurrences(db, ev["id"], [start])
    names = ["Ana", "Bia", "Caio"]
    for n in names:
        t = await athlete_with_profile(client, f"{n.lower()}@example.com", name=n)
        if n != "Caio":
            await _checkin(db, t, occ, at=start)
    r = await client.get(ATHLETES, headers=auth(gym_owner), params={"period": "all"})
    assert [(e["position"], e["name"]) for e in r.json()["entries"]] == [(1, "Ana"), (1, "Bia")]


async def test_gym_ranking_open_mats_and_checkins(client, gym_owner, db):
    _, _, _, _, _ = await _scenario(client, gym_owner, db)
    r = await client.get(GYMS, headers=auth(gym_owner))
    assert r.status_code == 200, r.text
    body = r.json()
    rows = [
        (e["position"], e["name"], e["open_mats_held"], e["checkins_received"], e["points"])
        for e in body["entries"]
    ]
    # Copa: 2 treinos com check-in (40) + 3 check-ins (15) = 55; Ipa: 20 + 5 = 25
    assert rows == [(1, "Copa Fight", 2, 3, 55), (2, "Ipa Grappling", 1, 1, 25)]
    assert body["me"]["name"] == "Copa Fight"

    r = await client.get(GYMS, headers=auth(gym_owner), params={"period": "all"})
    assert [(e["name"], e["points"]) for e in r.json()["entries"]] == [
        ("Copa Fight", 80),
        ("Ipa Grappling", 25),
    ]


async def test_gym_ranking_ignores_cancelled_and_future(client, gym_owner, db):
    copa = await create_gym(client, gym_owner, name="Copa Fight")
    ev = await create_event(client, gym_owner, copa["id"], recurrence={"by_weekday": ["SA"]})
    now = datetime.now(UTC)
    start = now - timedelta(hours=3)
    occ_cancel, occ_live = await _past_occurrences(
        db, ev["id"], [start, now - timedelta(minutes=10)]
    )
    await db.execute(
        update(EventOccurrence)
        .where(EventOccurrence.id == occ_cancel)
        .values(status=OccurrenceStatus.CANCELLED)
    )
    await db.commit()
    a = await athlete_with_profile(client)
    await _checkin(db, a, occ_live, at=now)
    r = await client.get(GYMS, headers=auth(a), params={"period": "all"})
    # treino ainda em andamento não conta como realizado, mas o check-in conta
    assert [(e["open_mats_held"], e["checkins_received"]) for e in r.json()["entries"]] == [(0, 1)]
    other = await register(client, "outra@example.com", "gym")
    assert (await client.get(GYMS, headers=auth(other))).json()["me"] is None


async def test_ranking_rejects_bad_period(client, athlete):
    r = await client.get(ATHLETES, headers=auth(athlete), params={"period": "ano"})
    assert r.status_code == 422
