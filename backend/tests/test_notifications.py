from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update

from app.models import EventOccurrence, Notification, PushDevice
from app.services import notifications
from tests.conftest import (
    BARRA,
    COPACABANA,
    IPANEMA,
    athlete_with_profile,
    auth,
    create_event,
    create_gym,
    register,
)

AREAS = "/api/v1/me/notification-areas"


async def test_area_crud_and_limit(client, athlete):
    r = await client.post(
        AREAS,
        headers=auth(athlete),
        json={
            "label": "Casa",
            "center": COPACABANA,
            "radius_km": 5,
            "modality_ids": [1, 1, 2],
            "training_types": ["open_mat"],
        },
    )
    assert r.status_code == 201, r.text
    area = r.json()
    assert area["radius_km"] == 5 and area["modality_ids"] == [1, 2]

    r = await client.patch(
        f"{AREAS}/{area['id']}", headers=auth(athlete), json={"radius_km": 12.5, "is_active": False}
    )
    assert r.json()["radius_km"] == 12.5 and r.json()["is_active"] is False

    for _ in range(4):
        await client.post(AREAS, headers=auth(athlete), json={"center": IPANEMA, "radius_km": 3})
    r = await client.post(AREAS, headers=auth(athlete), json={"center": IPANEMA, "radius_km": 3})
    assert r.status_code == 409

    other = await register(client, "o@example.com", "athlete")
    assert (await client.delete(f"{AREAS}/{area['id']}", headers=auth(other))).status_code == 404
    assert (await client.delete(f"{AREAS}/{area['id']}", headers=auth(athlete))).status_code == 204
    assert len((await client.get(AREAS, headers=auth(athlete))).json()) == 4


async def test_new_event_matches_areas_and_favorites(client, gym_owner):
    near_bjj = await athlete_with_profile(client, "bjj@example.com")
    near_boxe = await athlete_with_profile(client, "boxe@example.com")
    far = await athlete_with_profile(client, "longe@example.com")
    fan = await athlete_with_profile(client, "fa@example.com")
    inactive = await athlete_with_profile(client, "inativo@example.com")
    both = await athlete_with_profile(client, "ambos@example.com")

    await client.post(
        AREAS, headers=auth(near_bjj), json={"center": IPANEMA, "radius_km": 5, "modality_ids": [1]}
    )
    await client.post(
        AREAS,
        headers=auth(near_boxe),
        json={"center": IPANEMA, "radius_km": 5, "modality_ids": [6]},
    )
    await client.post(AREAS, headers=auth(far), json={"center": BARRA, "radius_km": 5})
    await client.post(
        AREAS, headers=auth(inactive), json={"center": IPANEMA, "radius_km": 5, "is_active": False}
    )
    await client.post(
        AREAS,
        headers=auth(both),
        json={"center": COPACABANA, "radius_km": 2, "training_types": ["open_mat"]},
    )

    gym = await create_gym(client, gym_owner)
    await client.put(f"/api/v1/gyms/{gym['id']}/favorite", headers=auth(fan))
    await client.put(f"/api/v1/gyms/{gym['id']}/favorite", headers=auth(both))

    await create_event(client, gym_owner, gym["id"], recurrence={"by_weekday": ["SA"]})

    async def got(tokens):
        items = (await client.get("/api/v1/me/notifications", headers=auth(tokens))).json()["items"]
        return [i for i in items if i["type"] == "new_event_nearby"]

    assert len(await got(near_bjj)) == 1
    assert len(await got(fan)) == 1
    assert len(await got(both)) == 1  # área + favorito = 1 aviso só
    assert await got(near_boxe) == []
    assert await got(far) == []
    assert await got(inactive) == []
    n = (await got(near_bjj))[0]
    assert n["title"] == "Treino novo: Open Mat de Jiu-Jitsu"
    assert "às 15h00" in n["body"] and n["data"]["occurrence_id"]

    # rascunho não notifica; só ao publicar
    draft = await create_event(client, gym_owner, gym["id"], title="Rascunho", publish=False)
    assert len(await got(fan)) == 1
    await client.post(f"/api/v1/events/{draft['id']}/publish", headers=auth(gym_owner))
    assert len(await got(fan)) == 2


async def test_blocked_user_gets_no_new_event_alert(client, gym_owner):
    fan = await athlete_with_profile(client, "fa@example.com")
    gym = await create_gym(client, gym_owner)
    await client.put(f"/api/v1/gyms/{gym['id']}/favorite", headers=auth(fan))
    await client.post(
        "/api/v1/me/blocks", headers=auth(fan), json={"user_id": gym["owner_user_id"]}
    )
    await create_event(client, gym_owner, gym["id"])
    items = (await client.get("/api/v1/me/notifications", headers=auth(fan))).json()["items"]
    assert items == []


async def test_inbox_pagination_and_mark_read(client, athlete, db):
    uid = athlete["user"]["id"]
    import uuid

    from app.models.enums import NotificationType

    for i in range(5):
        await notifications.notify(db, [uuid.UUID(uid)], NotificationType.EVENT_UPDATED, f"n{i}")
        await db.commit()
    h = auth(athlete)
    p1 = (await client.get("/api/v1/me/notifications?limit=3", headers=h)).json()
    assert [i["title"] for i in p1["items"]] == ["n4", "n3", "n2"] and p1["unread_count"] == 5
    p2 = (
        await client.get(f"/api/v1/me/notifications?limit=3&cursor={p1['next_cursor']}", headers=h)
    ).json()
    assert [i["title"] for i in p2["items"]] == ["n1", "n0"] and p2["next_cursor"] is None

    r = await client.post(
        "/api/v1/me/notifications/read", headers=h, json={"ids": [p1["items"][0]["id"]]}
    )
    assert r.json()["unread_count"] == 4
    r = await client.post("/api/v1/me/notifications/read", headers=h, json={"all": True})
    assert r.json()["unread_count"] == 0


async def test_push_dispatch_and_dead_tokens(client, gym_owner, db, sessionmaker_, fake_push):
    fan = await athlete_with_profile(client, "fa@example.com")
    h = auth(fan)
    good, dead = "ExponentPushToken[bom]", "ExponentPushToken[morto]"
    for token, platform in ((good, "ios"), (dead, "android")):
        r = await client.post(
            "/api/v1/me/push-devices",
            headers=h,
            json={"expo_push_token": token, "platform": platform},
        )
        assert r.status_code == 204
    r = await client.post(
        "/api/v1/me/push-devices",
        headers=h,
        json={"expo_push_token": "token-invalido", "platform": "ios"},
    )
    assert r.status_code == 422
    fake_push.dead_tokens.add(dead)

    gym = await create_gym(client, gym_owner)
    await client.put(f"/api/v1/gyms/{gym['id']}/favorite", headers=h)
    await create_event(client, gym_owner, gym["id"])

    async with sessionmaker_() as s:
        assert await notifications.dispatch_pending(s) == 1
    assert {m.token for m in fake_push.sent} == {good, dead}
    msg = next(m for m in fake_push.sent if m.token == good)
    assert msg.data["type"] == "new_event_nearby" and msg.data["occurrence_id"]

    tokens = set(await db.scalars(select(PushDevice.expo_push_token)))
    assert tokens == {good}
    pending = await db.scalar(select(Notification).where(Notification.pushed_at.is_(None)))
    assert pending is None

    # nada a reenviar
    async with sessionmaker_() as s:
        assert await notifications.dispatch_pending(s) == 0


async def test_reminders_sent_once(client, gym_owner, db, sessionmaker_):
    athlete = await athlete_with_profile(client)
    gym = await create_gym(client, gym_owner)
    ev = await create_event(client, gym_owner, gym["id"])
    occ_id = ev["upcoming_occurrences"][0]["id"]
    await client.post(f"/api/v1/occurrences/{occ_id}/attendance", headers=auth(athlete), json={})
    start = datetime.now(UTC) + timedelta(minutes=90)
    await db.execute(
        update(EventOccurrence)
        .where(EventOccurrence.id == occ_id)
        .values(starts_at=start, ends_at=start + timedelta(hours=2))
    )
    await db.commit()

    async with sessionmaker_() as s:
        assert await notifications.send_reminders(s) == 1
    async with sessionmaker_() as s:
        assert await notifications.send_reminders(s) == 0
    items = (await client.get("/api/v1/me/notifications", headers=auth(athlete))).json()["items"]
    assert items[0]["type"] == "event_reminder"


async def test_reschedule_notifies(client, gym_owner):
    athlete = await athlete_with_profile(client)
    gym = await create_gym(client, gym_owner)
    ev = await create_event(client, gym_owner, gym["id"])
    occ = ev["upcoming_occurrences"][0]
    await client.post(f"/api/v1/occurrences/{occ['id']}/attendance", headers=auth(athlete), json={})
    new_day = (datetime.fromisoformat(occ["starts_at"]) + timedelta(days=1)).date().isoformat()
    r = await client.patch(
        f"/api/v1/occurrences/{occ['id']}",
        headers=auth(gym_owner),
        json={"start_date": new_day, "start_time": "11:00"},
    )
    assert r.status_code == 200
    items = (await client.get("/api/v1/me/notifications", headers=auth(athlete))).json()["items"]
    assert items[0]["type"] == "event_updated" and "11h00" in items[0]["body"]
