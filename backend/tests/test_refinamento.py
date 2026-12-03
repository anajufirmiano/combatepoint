from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update

from app.models import EventOccurrence
from app.services.ranking import current_month, month_window
from tests.conftest import (
    COPACABANA,
    IPANEMA,
    athlete_with_profile,
    auth,
    create_event,
    create_gym,
    upload_image,
)
from tests.test_ranking import _checkin, _past_occurrences

DIRECTORY = "/api/v1/gyms/directory"


# --- Capa da academia --------------------------------------------------------------


async def test_gym_cover_upload_shows_on_detail_and_directory(client, gym_owner, athlete):
    gym = await create_gym(client, gym_owner, name="Copa Fight")
    cover = await upload_image(client, gym_owner, purpose="gym_cover")
    r = await client.patch(
        f"/api/v1/gyms/{gym['id']}", headers=auth(gym_owner), json={"cover_id": cover["id"]}
    )
    assert r.status_code == 200, r.text
    assert r.json()["cover_url"]
    item = (await client.get(DIRECTORY, headers=auth(athlete), params={"q": "copa"})).json()[0]
    assert item["cover_url"] == r.json()["cover_url"]
    # removendo a capa
    r = await client.patch(
        f"/api/v1/gyms/{gym['id']}", headers=auth(gym_owner), json={"cover_id": None}
    )
    assert r.json()["cover_url"] is None


async def test_cover_must_be_a_cover_from_a_gym_account(client, gym_owner, athlete):
    gym = await create_gym(client, gym_owner)
    r = await client.post(
        "/api/v1/uploads",
        headers=auth(athlete),
        json={"purpose": "gym_cover", "content_type": "image/jpeg", "size_bytes": 10},
    )
    assert r.status_code == 403
    logo = await upload_image(client, gym_owner, purpose="gym_logo")
    r = await client.patch(
        f"/api/v1/gyms/{gym['id']}", headers=auth(gym_owner), json={"cover_id": logo["id"]}
    )
    assert r.status_code == 422


# --- Filtro "Open Mat Hoje" ------------------------------------------------------


async def test_directory_open_today_filter(client, gym_owner, athlete, db):
    copa = await create_gym(client, gym_owner, name="Copa Fight", location=COPACABANA)
    await create_gym(client, gym_owner, name="Ipa Fight", location=IPANEMA)
    event = await create_event(client, gym_owner, copa["id"])
    occ = await db.scalar(select(EventOccurrence.id).where(EventOccurrence.event_id == event["id"]))
    now = datetime.now(UTC)
    await db.execute(
        update(EventOccurrence)
        .where(EventOccurrence.id == occ)
        .values(starts_at=now, ends_at=now + timedelta(hours=1))
    )
    await db.commit()
    r = await client.get(DIRECTORY, headers=auth(athlete), params={"open_today": True})
    assert [g["name"] for g in r.json()] == ["Copa Fight"]


# --- Ranking de meses anteriores ---------------------------------------------------


def test_month_window_crosses_the_year():
    start, end = month_window(2026, 12)
    assert start.isoformat() == "2026-12-01T03:00:00+00:00"
    assert end.isoformat() == "2027-01-01T03:00:00+00:00"


async def test_ranking_previous_month(client, gym_owner, db):
    copa = await create_gym(client, gym_owner, name="Copa Fight")
    ev = await create_event(client, gym_owner, copa["id"], recurrence={"by_weekday": ["SA"]})
    start, _ = month_window(2026, 10)
    (occ,) = await _past_occurrences(db, ev["id"], [start + timedelta(days=3)])
    a = await athlete_with_profile(client, "ana@example.com", name="Ana Lima")
    await _checkin(db, a, occ, at=start + timedelta(days=3, hours=1))

    r = await client.get("/api/v1/ranking/athletes", headers=auth(a), params={"month": "2026-10"})
    body = r.json()
    assert body["month"] == "2026-10"
    assert [(e["name"], e["points"]) for e in body["entries"]] == [("Ana Lima", 10)]
    r = await client.get("/api/v1/ranking/gyms", headers=auth(a), params={"month": "2026-10"})
    assert [(e["name"], e["points"]) for e in r.json()["entries"]] == [("Copa Fight", 25)]
    # outro mês: ninguém pontuou
    r = await client.get("/api/v1/ranking/athletes", headers=auth(a), params={"month": "2026-09"})
    assert r.json()["entries"] == []
    # sem mês = mês atual
    r = await client.get("/api/v1/ranking/athletes", headers=auth(a))
    assert r.json()["month"] == current_month()
    assert (
        await client.get("/api/v1/ranking/athletes", headers=auth(a), params={"period": "all"})
    ).json()["month"] is None


async def test_ranking_rejects_future_or_bad_month(client, athlete):
    url = "/api/v1/ranking/athletes"
    assert (
        await client.get(url, headers=auth(athlete), params={"month": "2026-13"})
    ).status_code == 422
    assert (
        await client.get(url, headers=auth(athlete), params={"month": "2999-01"})
    ).status_code == 422
