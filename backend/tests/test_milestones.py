"""Conquistas de check-in (marcos de open mats)."""

import asyncio
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from alembic.config import Config
from sqlalchemy import func, select, text, update
from sqlalchemy.exc import IntegrityError

from alembic import command
from app.models import Attendance, User, UserMilestone
from app.services import data_export, milestones
from tests.conftest import (
    COPACABANA,
    TEST_DB_URL,
    athlete_with_profile,
    auth,
    create_event,
    create_gym,
    start_now,
)

GPS = {"method": "gps", "location": COPACABANA}


async def _open_mat(client, gym_owner, gym_id, db, athlete, training_type="open_mat"):
    """Cria um treino (open mat por padrão) acontecendo agora, com o atleta confirmado."""
    ev = await create_event(client, gym_owner, gym_id, training_type=training_type)
    occ_id = ev["upcoming_occurrences"][0]["id"]
    r = await client.post(
        f"/api/v1/occurrences/{occ_id}/attendance", headers=auth(athlete), json={}
    )
    assert r.status_code == 201, r.text
    await start_now(db, occ_id)
    return occ_id, r.json()["id"]


async def _check_in(client, athlete, occ_id):
    r = await client.post(f"/api/v1/occurrences/{occ_id}/check-in", headers=auth(athlete), json=GPS)
    assert r.status_code == 200, r.text
    return r.json()


async def _count(db, athlete_id=None):
    stmt = select(func.count()).select_from(UserMilestone)
    if athlete_id:
        stmt = stmt.where(UserMilestone.user_id == uuid.UUID(athlete_id))
    return await db.scalar(stmt)


async def test_first_check_in_unlocks_first_milestone(client, gym_owner, db):
    athlete = await athlete_with_profile(client)
    gym = await create_gym(client, gym_owner)
    occ_id, _ = await _open_mat(client, gym_owner, gym["id"], db, athlete)

    body = await _check_in(client, athlete, occ_id)

    m = body["unlocked_milestone"]
    assert m["code"] == "open_mats_1"
    assert m["title"] == "Primeiro open mat"
    assert m["checkin_count"] == 1
    assert m["days_since_first_checkin"] == 1  # mínimo de 1 dia
    assert m["message"]
    assert m["unlocked_at"] == body["checked_in_at"]

    r = await client.get("/api/v1/me/milestones", headers=auth(athlete))
    assert r.status_code == 200
    assert [x["code"] for x in r.json()] == ["open_mats_1"]

    # Entra na cópia de dados do titular (LGPD art. 18)
    row = (await db.scalars(select(UserMilestone))).one()
    user = await db.get(User, row.user_id)
    exported = await data_export.export_user_data(db, user)
    assert [c["milestone_code"] for c in exported["conquistas"]] == ["open_mats_1"]


async def test_same_milestone_never_fires_twice(client, gym_owner, db):
    athlete = await athlete_with_profile(client)
    gym = await create_gym(client, gym_owner)
    occ1, _ = await _open_mat(client, gym_owner, gym["id"], db, athlete)
    occ2, _ = await _open_mat(client, gym_owner, gym["id"], db, athlete)

    assert (await _check_in(client, athlete, occ1))["unlocked_milestone"]["code"] == "open_mats_1"
    # Segundo check-in: nenhum marco novo
    assert (await _check_in(client, athlete, occ2))["unlocked_milestone"] is None
    assert await _count(db) == 1

    # Recalcular de novo (ex.: check-in simultâneo) não regrava nem anuncia
    row = (await db.scalars(select(UserMilestone))).one()
    assert await milestones.record_after_check_in(db, row.user_id, datetime.now(UTC)) is None
    await db.commit()
    assert await _count(db) == 1

    # E o banco recusa duplicata mesmo fora do serviço (restrição única)
    db.add(
        UserMilestone(
            user_id=row.user_id,
            milestone_code="open_mats_1",
            checkin_count=1,
            days_since_first_checkin=1,
            unlocked_at=datetime.now(UTC),
        )
    )
    with pytest.raises(IntegrityError):
        await db.commit()
    await db.rollback()


async def test_fifth_open_mat_counts_days_since_first(client, gym_owner, db):
    athlete = await athlete_with_profile(client)
    gym = await create_gym(client, gym_owner)
    occs = [(await _open_mat(client, gym_owner, gym["id"], db, athlete))[0] for _ in range(5)]
    for occ_id in occs[:4]:
        await _check_in(client, athlete, occ_id)
    # Os 4 primeiros foram nas últimas semanas: o primeiro há 30 dias
    first = datetime.now(UTC) - timedelta(days=30)
    for i, occ_id in enumerate(occs[:4]):
        await db.execute(
            update(Attendance)
            .where(Attendance.occurrence_id == uuid.UUID(occ_id))
            .values(checked_in_at=first + timedelta(days=7 * i))
        )
    await db.commit()

    m = (await _check_in(client, athlete, occs[4]))["unlocked_milestone"]
    assert m["code"] == "open_mats_5"
    assert m["title"] == "5 open mats"
    assert m["checkin_count"] == 5
    assert m["days_since_first_checkin"] == 30

    r = await client.get("/api/v1/me/milestones", headers=auth(athlete))
    assert [x["code"] for x in r.json()] == ["open_mats_1", "open_mats_5"]


async def test_manual_check_in_records_milestone_without_card_for_gym(client, gym_owner, db):
    athlete = await athlete_with_profile(client)
    gym = await create_gym(client, gym_owner)
    _, att_id = await _open_mat(client, gym_owner, gym["id"], db, athlete)

    r = await client.post(f"/api/v1/attendances/{att_id}/check-in", headers=auth(gym_owner))
    assert r.status_code == 200, r.text
    assert r.json()["checkin_method"] == "manual"
    assert r.json()["unlocked_milestone"] is None  # o card é do atleta, não da academia

    r = await client.get("/api/v1/me/milestones", headers=auth(athlete))
    assert [x["code"] for x in r.json()] == ["open_mats_1"]


async def test_gym_cannot_list_milestones(client, gym_owner):
    assert (await client.get("/api/v1/me/milestones", headers=auth(gym_owner))).status_code == 403


async def test_only_open_mats_count(client, gym_owner, db):
    """Foco do CombatePoint: sparring, randori e treino conjunto não contam nem disparam."""
    athlete = await athlete_with_profile(client)
    gym = await create_gym(client, gym_owner)
    others = ["open_sparring", "randori_interclub", "joint_training"]
    for training_type in others:
        occ_id, _ = await _open_mat(client, gym_owner, gym["id"], db, athlete, training_type)
        assert (await _check_in(client, athlete, occ_id))["unlocked_milestone"] is None
    _, att_id = await _open_mat(client, gym_owner, gym["id"], db, athlete, "open_sparring")
    r = await client.post(f"/api/v1/attendances/{att_id}/check-in", headers=auth(gym_owner))
    assert r.status_code == 200, r.text
    assert await _count(db) == 0

    # O primeiro open mat de verdade é o marco 1, mesmo depois de 4 outros check-ins
    occ_id, _ = await _open_mat(client, gym_owner, gym["id"], db, athlete)
    m = (await _check_in(client, athlete, occ_id))["unlocked_milestone"]
    assert m["code"] == "open_mats_1" and m["checkin_count"] == 1
    assert m["days_since_first_checkin"] == 1


def test_days_between_uses_app_timezone():
    # 23h de domingo em SP (02h UTC de segunda) até 10h de segunda em SP: 1 dia
    first = datetime(2026, 12, 7, 2, 0, tzinfo=UTC)
    assert milestones.days_between(first, datetime(2026, 12, 7, 13, 0, tzinfo=UTC)) == 1
    assert milestones.days_between(first, first) == 1  # mínimo de 1
    assert milestones.days_between(first, first + timedelta(days=10)) == 10


async def test_migration_backfills_milestones_already_reached(client, gym_owner, db):
    """Quem já tinha check-ins antes do deploy recebe os marcos sem anúncio novo."""
    athlete = await athlete_with_profile(client)
    gym = await create_gym(client, gym_owner)
    occs = [(await _open_mat(client, gym_owner, gym["id"], db, athlete))[0] for _ in range(6)]
    for occ_id in occs[:5]:
        await _check_in(client, athlete, occ_id)
    # Um sparring no meio não entra na contagem do backfill
    sparring, _ = await _open_mat(client, gym_owner, gym["id"], db, athlete, "open_sparring")
    await _check_in(client, athlete, sparring)
    base = datetime(2026, 11, 1, 15, 0, tzinfo=UTC)
    for i, occ_id in enumerate(occs[:5]):
        await db.execute(
            update(Attendance)
            .where(Attendance.occurrence_id == uuid.UUID(occ_id))
            .values(checked_in_at=base + timedelta(days=3 * i))
        )
    await db.commit()

    cfg = Config("alembic.ini")
    cfg.attributes["database_url"] = TEST_DB_URL
    await asyncio.to_thread(command.downgrade, cfg, "0010")
    await asyncio.to_thread(command.upgrade, cfg, "head")

    rows = (
        await db.execute(
            text(
                "SELECT milestone_code, checkin_count, days_since_first_checkin, unlocked_at "
                "FROM user_milestones ORDER BY checkin_count"
            )
        )
    ).all()
    assert [(r[0], r[1], r[2]) for r in rows] == [("open_mats_1", 1, 1), ("open_mats_5", 5, 12)]
    assert rows[1][3] == base + timedelta(days=12)

    # O próximo check-in (6º) não repete nenhum marco
    assert (await _check_in(client, athlete, occs[5]))["unlocked_milestone"] is None
