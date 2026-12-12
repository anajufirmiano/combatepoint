"""'Eu vou', aprovação pela academia, vagas e check-in."""

import hmac
import uuid
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException, status
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models import AthleteProfile, Attendance, EventOccurrence, User
from app.models.enums import (
    AccessMode,
    AttendanceStatus,
    CheckinMethod,
    EventStatus,
    NotificationType,
    OccurrenceStatus,
)
from app.models.milestone import UserMilestone
from app.schemas.attendance import AttendanceIn, AttendanceOut, AttendeeOut, CheckInIn
from app.services import milestones, notifications
from app.services.athletes import modalities_out
from app.services.blocks import blocked_user_ids, is_blocked_between
from app.services.geo import geog_point
from app.services.grading import age_of
from app.services.storage import media_url

ACTIVE = (AttendanceStatus.PENDING, AttendanceStatus.CONFIRMED)


def _now() -> datetime:
    return datetime.now(UTC)


async def lock_occurrence(db: AsyncSession, occurrence_id: uuid.UUID) -> EventOccurrence:
    """Trava a linha da data para que duas confirmações não disputem a última vaga."""
    occ = await db.scalar(
        select(EventOccurrence)
        .where(EventOccurrence.id == occurrence_id)
        .with_for_update(of=EventOccurrence)
        .execution_options(populate_existing=True)
    )
    if occ is None or occ.event.status == EventStatus.DRAFT:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Treino não encontrado")
    return occ


def _ensure_has_room(occ: EventOccurrence) -> None:
    capacity = occ.event.capacity
    if capacity is not None and occ.confirmed_count >= capacity:
        raise HTTPException(status.HTTP_409_CONFLICT, "Treino lotado")


async def _bump(db: AsyncSession, occ: EventOccurrence, delta: int) -> None:
    await db.execute(
        update(EventOccurrence)
        .where(EventOccurrence.id == occ.id)
        .values(confirmed_count=EventOccurrence.confirmed_count + delta)
    )


async def attend(
    db: AsyncSession, occurrence_id: uuid.UUID, athlete: User, data: AttendanceIn
) -> Attendance:
    profile = await db.get(AthleteProfile, athlete.id)
    if profile is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Complete seu perfil antes")
    occ = await lock_occurrence(db, occurrence_id)
    event = occ.event
    if occ.status != OccurrenceStatus.SCHEDULED or event.status != EventStatus.PUBLISHED:
        raise HTTPException(status.HTTP_409_CONFLICT, "Este treino não está aberto")
    if occ.starts_at <= _now():
        raise HTTPException(status.HTTP_409_CONFLICT, "O treino já começou")
    if await is_blocked_between(db, athlete.id, event.gym.owner_user_id):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Não é possível participar deste treino")
    if any(e.is_required for e in event.equipment) and not data.equipment_ack:
        raise HTTPException(422, "Confirme que vai levar os equipamentos obrigatórios")

    att = await db.scalar(
        select(Attendance).where(
            Attendance.occurrence_id == occ.id, Attendance.athlete_id == athlete.id
        )
    )
    if att is not None:
        if att.status in ACTIVE:
            raise HTTPException(status.HTTP_409_CONFLICT, "Você já está nesta lista")
        if att.status in (AttendanceStatus.REJECTED, AttendanceStatus.REMOVED_BY_GYM):
            raise HTTPException(status.HTTP_409_CONFLICT, "A academia recusou sua participação")
    else:
        att = Attendance(occurrence_id=occ.id, athlete_id=athlete.id)
        db.add(att)

    att.athlete_message = data.message
    att.equipment_ack = data.equipment_ack
    att.decided_by = att.decided_at = att.rejection_reason = None
    att.status = AttendanceStatus.PENDING
    await db.flush()
    if event.access_mode == AccessMode.OPEN:
        _ensure_has_room(occ)
        att.status = AttendanceStatus.CONFIRMED
        await _bump(db, occ, +1)
    else:
        await notifications.notify(
            db,
            [event.gym.owner_user_id],
            NotificationType.ATTENDANCE_REQUESTED,
            f"{profile.full_name} quer participar",
            f"{event.title} • {notifications.when_pt(occ.starts_at, event.timezone)}",
            {"occurrence_id": occ.id, "attendance_id": att.id},
        )
    await db.commit()
    await db.refresh(att)
    return att


async def cancel_own(db: AsyncSession, occurrence_id: uuid.UUID, athlete: User) -> Attendance:
    occ = await lock_occurrence(db, occurrence_id)
    att = await db.scalar(
        select(Attendance).where(
            Attendance.occurrence_id == occ.id,
            Attendance.athlete_id == athlete.id,
            Attendance.status.in_(ACTIVE),
        )
    )
    if att is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Você não está nesta lista")
    if att.checked_in_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Você já fez check-in")
    if att.status == AttendanceStatus.CONFIRMED:
        await _bump(db, occ, -1)
    att.status = AttendanceStatus.CANCELLED_BY_ATHLETE
    await db.commit()
    return att


async def get_attendance_for_owner(
    db: AsyncSession, attendance_id: uuid.UUID, owner: User
) -> Attendance:
    att = await db.get(Attendance, attendance_id)
    if att is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Participação não encontrada")
    occ = await db.get(EventOccurrence, att.occurrence_id)
    if occ.event.gym.owner_user_id != owner.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Você não gerencia este treino")
    return att


async def approve(db: AsyncSession, att: Attendance, owner: User) -> Attendance:
    occ = await lock_occurrence(db, att.occurrence_id)
    await db.refresh(att)
    if att.status != AttendanceStatus.PENDING:
        raise HTTPException(status.HTTP_409_CONFLICT, "Só solicitações pendentes")
    _ensure_has_room(occ)
    att.status = AttendanceStatus.CONFIRMED
    att.decided_by, att.decided_at = owner.id, _now()
    await _bump(db, occ, +1)
    await notifications.notify(
        db,
        [att.athlete_id],
        NotificationType.ATTENDANCE_APPROVED,
        f"Você está confirmado: {occ.event.title}",
        f"{occ.event.gym.name} • {notifications.when_pt(occ.starts_at, occ.event.timezone)}",
        {"occurrence_id": occ.id},
    )
    await db.commit()
    return att


async def reject(
    db: AsyncSession, att: Attendance, owner: User, reason: str | None, *, remove: bool = False
) -> Attendance:
    occ = await lock_occurrence(db, att.occurrence_id)
    await db.refresh(att)
    allowed = ACTIVE if remove else (AttendanceStatus.PENDING,)
    if att.status not in allowed:
        raise HTTPException(status.HTTP_409_CONFLICT, "Status não permite esta ação")
    if att.status == AttendanceStatus.CONFIRMED:
        await _bump(db, occ, -1)
    att.status = AttendanceStatus.REMOVED_BY_GYM if remove else AttendanceStatus.REJECTED
    att.decided_by, att.decided_at, att.rejection_reason = owner.id, _now(), reason
    await notifications.notify(
        db,
        [att.athlete_id],
        NotificationType.ATTENDANCE_REJECTED,
        f"Participação não aprovada: {occ.event.title}",
        reason or occ.event.gym.name,
        {"occurrence_id": occ.id},
    )
    await db.commit()
    return att


# --- Check-in ----------------------------------------------------------------


def _check_window(occ: EventOccurrence) -> None:
    now = _now()
    opens = occ.starts_at - timedelta(minutes=settings.checkin_opens_minutes_before)
    if occ.status != OccurrenceStatus.SCHEDULED:
        raise HTTPException(status.HTTP_409_CONFLICT, "Este treino não está agendado")
    if now < opens:
        raise HTTPException(status.HTTP_409_CONFLICT, "O check-in ainda não abriu")
    if now > occ.ends_at:
        raise HTTPException(status.HTTP_409_CONFLICT, "O treino já terminou")


async def check_in(
    db: AsyncSession, occurrence_id: uuid.UUID, athlete: User, data: CheckInIn
) -> tuple[Attendance, UserMilestone | None]:
    """Valida o check-in do atleta e devolve a conquista desbloqueada (se houver)."""
    occ = await db.get(EventOccurrence, occurrence_id)
    if occ is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Treino não encontrado")
    att = await db.scalar(
        select(Attendance).where(
            Attendance.occurrence_id == occ.id, Attendance.athlete_id == athlete.id
        )
    )
    if att is None or att.status != AttendanceStatus.CONFIRMED:
        raise HTTPException(status.HTTP_409_CONFLICT, "Sua presença não está confirmada")
    if att.checked_in_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Check-in já feito")
    _check_window(occ)

    if data.method == "gps":
        near = await db.scalar(
            select(
                func.ST_DWithin(
                    EventOccurrence.location,
                    geog_point(data.location.lat, data.location.lng),
                    settings.checkin_radius_m,
                )
            ).where(EventOccurrence.id == occ.id)
        )
        if not near:
            raise HTTPException(
                422, f"Você precisa estar a até {settings.checkin_radius_m} m do local"
            )
        att.checkin_method = CheckinMethod.GPS
    else:
        if not occ.checkin_code or not hmac.compare_digest(occ.checkin_code, data.code):
            raise HTTPException(422, "Código de check-in inválido")
        att.checkin_method = CheckinMethod.QR_CODE
    att.checked_in_at = _now()
    await db.flush()
    unlocked = None
    if milestones.counts_for_milestones(occ):
        unlocked = await milestones.record_after_check_in(db, athlete.id, att.checked_in_at)
    await db.commit()
    return att, unlocked


async def manual_check_in(db: AsyncSession, att: Attendance) -> Attendance:
    occ = await db.get(EventOccurrence, att.occurrence_id)
    if att.status != AttendanceStatus.CONFIRMED:
        raise HTTPException(status.HTTP_409_CONFLICT, "Presença não confirmada")
    if att.checked_in_at is None:
        _check_window(occ)
        att.checked_in_at = _now()
        att.checkin_method = CheckinMethod.MANUAL
        await db.flush()
        # O marco fica registrado; a academia não recebe o card (é do atleta)
        if milestones.counts_for_milestones(occ):
            await milestones.record_after_check_in(db, att.athlete_id, att.checked_in_at)
        await db.commit()
    return att


# --- Listagens ---------------------------------------------------------------


async def list_attendees(db: AsyncSession, occ: EventOccurrence, viewer: User) -> list[AttendeeOut]:
    is_owner = occ.event.gym.owner_user_id == viewer.id
    statuses = ACTIVE if is_owner else (AttendanceStatus.CONFIRMED,)
    stmt = (
        select(Attendance, AthleteProfile)
        .join(AthleteProfile, AthleteProfile.user_id == Attendance.athlete_id)
        .where(Attendance.occurrence_id == occ.id, Attendance.status.in_(statuses))
        .order_by(Attendance.status.desc(), Attendance.created_at)
    )
    blocked = await blocked_user_ids(db, viewer.id)
    if blocked:
        stmt = stmt.where(Attendance.athlete_id.not_in(blocked))
    out = []
    for att, profile in (await db.execute(stmt)).all():
        item = AttendeeOut(
            attendance_id=att.id,
            athlete_id=profile.user_id,
            full_name=profile.full_name,
            avatar_url=media_url(profile.avatar),
            sex=profile.sex,
            modalities=modalities_out(profile),
            status=att.status,
            checked_in=att.checked_in_at is not None,
        )
        if is_owner:
            # Idade e peso só para a academia (triagem de sparring; protege menores)
            item.age = age_of(profile.birth_date)
            item.approx_weight_kg = profile.approx_weight_kg
            item.message = att.athlete_message
            item.equipment_ack = att.equipment_ack
            item.requested_at = att.created_at
        out.append(item)
    return out


async def my_attendances(
    db: AsyncSession, athlete: User, *, upcoming: bool, limit: int = 50
) -> list[tuple[Attendance, EventOccurrence]]:
    now = _now()
    stmt = (
        select(Attendance, EventOccurrence)
        .join(EventOccurrence, EventOccurrence.id == Attendance.occurrence_id)
        .where(Attendance.athlete_id == athlete.id)
        .limit(limit)
    )
    if upcoming:
        stmt = stmt.where(EventOccurrence.ends_at >= now, Attendance.status.in_(ACTIVE)).order_by(
            EventOccurrence.starts_at
        )
    else:
        stmt = stmt.where(EventOccurrence.ends_at < now).order_by(EventOccurrence.starts_at.desc())
    return list((await db.execute(stmt)).all())


def attendance_out(att: Attendance, unlocked: UserMilestone | None = None) -> AttendanceOut:
    return AttendanceOut(
        unlocked_milestone=milestones.milestone_out(unlocked) if unlocked else None,
        id=att.id,
        occurrence_id=att.occurrence_id,
        status=att.status,
        equipment_ack=att.equipment_ack,
        rejection_reason=att.rejection_reason,
        checked_in_at=att.checked_in_at,
        checkin_method=att.checkin_method,
        created_at=att.created_at,
    )
