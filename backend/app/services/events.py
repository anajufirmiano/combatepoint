import secrets
import uuid
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import HTTPException, status
from sqlalchemy import delete, exists, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models import Attendance, Event, EventEquipment, EventOccurrence, Gym, User
from app.models.enums import EventStatus, NotificationType, OccurrenceStatus, PriceType
from app.schemas.catalog import EquipmentOut, ModalityBrief
from app.schemas.event import (
    EventCreate,
    EventEquipmentOut,
    EventOut,
    EventUpdate,
    OccurrenceBrief,
    OccurrenceReschedule,
)
from app.services import catalog, notifications, recurrence
from app.services.geo import to_latlng, to_wkt_point
from app.services.gyms import gym_brief

SCHEDULE_FIELDS = {"start_date", "start_time", "duration_minutes", "timezone", "recurrence"}


def _now() -> datetime:
    return datetime.now(UTC)


def _check_timezone(tz: str) -> str:
    try:
        ZoneInfo(tz)
    except (ZoneInfoNotFoundError, ValueError):
        raise HTTPException(422, f"Fuso inválido: {tz}") from None
    return tz


def _unprocessable(msg: str) -> HTTPException:
    return HTTPException(422, msg)


async def get_event(db: AsyncSession, event_id: uuid.UUID) -> Event:
    event = await db.get(Event, event_id)
    if event is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Evento não encontrado")
    return event


def is_owner(event: Event, user: User) -> bool:
    return event.gym.owner_user_id == user.id


async def get_visible_event(db: AsyncSession, event_id: uuid.UUID, viewer: User) -> Event:
    event = await get_event(db, event_id)
    if event.status == EventStatus.DRAFT and not is_owner(event, viewer):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Evento não encontrado")
    return event


async def get_owned_event(db: AsyncSession, event_id: uuid.UUID, user: User) -> Event:
    event = await get_event(db, event_id)
    if not is_owner(event, user):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Você não gerencia este evento")
    return event


async def _set_relations(db: AsyncSession, event: Event, data: EventCreate | EventUpdate) -> None:
    if data.modality_ids is not None:
        event.modalities = await catalog.load_modalities(db, data.modality_ids)
    if data.equipment is not None:
        ids = [e.equipment_id for e in data.equipment]
        if len(ids) != len(set(ids)):
            raise _unprocessable("Equipamento repetido")
        await catalog.validate_equipment(db, ids)
        event.equipment = [
            EventEquipment(equipment_id=e.equipment_id, is_required=e.is_required)
            for e in data.equipment
        ]


def _check_price(event: Event) -> None:
    if event.price_type == PriceType.FREE:
        event.price_cents = None
    elif not event.price_cents:
        raise _unprocessable("day use exige price_cents")


async def create_event(db: AsyncSession, gym: Gym, user: User, data: EventCreate) -> Event:
    tz = _check_timezone(data.timezone or settings.default_timezone)
    first = recurrence.local_to_utc(data.start_date, data.start_time, tz)
    if data.recurrence is None and first < _now():
        raise _unprocessable("A data do treino já passou")
    if data.recurrence and data.recurrence.until and data.recurrence.until < data.start_date:
        raise _unprocessable("A repetição termina antes do início")

    event = Event(
        gym_id=gym.id,
        created_by=user.id,
        title=data.title,
        description=data.description,
        training_type=data.training_type,
        level=data.level,
        access_mode=data.access_mode,
        price_type=data.price_type,
        price_cents=data.price_cents,
        capacity=data.capacity,
        safety_notes=data.safety_notes,
        location=to_wkt_point(data.location or to_latlng(gym.location)),
        address_override=data.address_override,
        timezone=tz,
        first_starts_at=first,
        duration_minutes=data.duration_minutes,
        rrule=recurrence.build_rrule(data.recurrence) if data.recurrence else None,
        recurrence_until=data.recurrence.until if data.recurrence else None,
        status=EventStatus.DRAFT,
    )
    await _set_relations(db, event, data)
    db.add(event)
    await db.flush()
    if data.publish:
        await _publish(db, event)
    await db.commit()
    return await _reloaded(db, event)


async def update_event(db: AsyncSession, event: Event, data: EventUpdate) -> Event:
    if event.status == EventStatus.CANCELLED:
        raise HTTPException(status.HTTP_409_CONFLICT, "Evento cancelado não pode ser editado")
    changes = data.model_dump(exclude_unset=True)
    schedule_changed = bool(SCHEDULE_FIELDS & changes.keys()) or data.clear_recurrence

    simple = {
        "title",
        "description",
        "training_type",
        "level",
        "access_mode",
        "price_type",
        "price_cents",
        "capacity",
        "safety_notes",
        "address_override",
    }
    for key in simple & changes.keys():
        setattr(event, key, changes[key])
    _check_price(event)
    await _set_relations(db, event, data)

    location_changed = "location" in changes
    if location_changed:
        event.location = (
            to_wkt_point(data.location)
            if data.location
            else to_wkt_point(to_latlng(event.gym.location))
        )

    if schedule_changed:
        tz = _check_timezone(data.timezone or event.timezone)
        local_first = event.first_starts_at.astimezone(ZoneInfo(event.timezone))
        start_date = data.start_date or local_first.date()
        start_time = data.start_time or local_first.time().replace(tzinfo=None)
        event.timezone = tz
        event.first_starts_at = recurrence.local_to_utc(start_date, start_time, tz)
        event.duration_minutes = data.duration_minutes or event.duration_minutes
        if data.clear_recurrence:
            event.rrule, event.recurrence_until = None, None
        elif data.recurrence is not None:
            event.rrule = recurrence.build_rrule(data.recurrence)
            event.recurrence_until = data.recurrence.until

    await db.flush()
    if event.status == EventStatus.PUBLISHED:
        if schedule_changed:
            await _drop_future_unattended(db, event)
        if location_changed:
            await db.execute(
                update(EventOccurrence)
                .where(EventOccurrence.event_id == event.id, EventOccurrence.starts_at >= _now())
                .values(location=event.location)
            )
        await materialize(db, event)
    await db.commit()
    return await _reloaded(db, event)


async def _drop_future_unattended(db: AsyncSession, event: Event) -> None:
    """Ao mudar o horário/recorrência, apaga datas futuras sem nenhuma presença.

    Datas futuras que já têm presenças são mantidas (a academia cancela ou remarca
    individualmente, e os atletas são avisados na Fase 2).
    """
    await db.execute(
        delete(EventOccurrence).where(
            EventOccurrence.event_id == event.id,
            EventOccurrence.starts_at >= _now(),
            EventOccurrence.status == OccurrenceStatus.SCHEDULED,
            EventOccurrence.is_exception.is_(False),
            ~exists().where(Attendance.occurrence_id == EventOccurrence.id),
        )
    )


async def _publish(db: AsyncSession, event: Event) -> None:
    event.status = EventStatus.PUBLISHED
    event.published_at = event.published_at or _now()
    await db.flush()
    created = await materialize(db, event)
    if created == 0 and event.rrule is not None:
        raise _unprocessable("A repetição não gera nenhuma data futura")
    await db.refresh(event)
    await notifications.notify_new_event(db, event)


async def publish(db: AsyncSession, event: Event) -> Event:
    if event.status != EventStatus.DRAFT:
        raise HTTPException(status.HTTP_409_CONFLICT, "Só rascunhos podem ser publicados")
    if event.rrule is None and event.first_starts_at < _now():
        raise _unprocessable("A data do treino já passou")
    await _publish(db, event)
    await db.commit()
    return await _reloaded(db, event)


async def cancel_event(db: AsyncSession, event: Event) -> Event:
    if event.status == EventStatus.CANCELLED:
        raise HTTPException(status.HTTP_409_CONFLICT, "Evento já cancelado")
    future_ids = list(
        await db.scalars(
            select(EventOccurrence.id).where(
                EventOccurrence.event_id == event.id,
                EventOccurrence.starts_at >= _now(),
                EventOccurrence.status == OccurrenceStatus.SCHEDULED,
            )
        )
    )
    if future_ids and event.status == EventStatus.PUBLISHED:
        users = await notifications.attendee_user_ids(db, future_ids)
        await notifications.notify(
            db,
            users,
            NotificationType.OCCURRENCE_CANCELLED,
            f"Treino cancelado: {event.title}",
            f"{event.gym.name} cancelou as próximas datas.",
            {"event_id": event.id},
        )
    event.status = EventStatus.CANCELLED
    await db.execute(
        update(EventOccurrence)
        .where(
            EventOccurrence.event_id == event.id,
            EventOccurrence.starts_at >= _now(),
            EventOccurrence.status == OccurrenceStatus.SCHEDULED,
        )
        .values(status=OccurrenceStatus.CANCELLED, cancel_reason="Evento cancelado")
    )
    await db.commit()
    return await _reloaded(db, event)


async def materialize(db: AsyncSession, event: Event, now: datetime | None = None) -> int:
    """Cria as ocorrências que faltam na janela [agora, agora + horizonte). Idempotente."""
    if event.status != EventStatus.PUBLISHED:
        return 0
    now = now or _now()
    if event.rrule is None:
        starts = [event.first_starts_at]
    else:
        starts = recurrence.expand(
            first_starts_at=event.first_starts_at,
            tz=event.timezone,
            rule=event.rrule,
            until=event.recurrence_until,
            window_start=now,
            window_end=now + timedelta(days=settings.occurrence_horizon_days),
        )
    if not starts:
        return 0
    duration = timedelta(minutes=event.duration_minutes)
    rows = [
        {
            "id": uuid.uuid4(),
            "event_id": event.id,
            "original_starts_at": s,
            "starts_at": s,
            "ends_at": s + duration,
            "gym_id": event.gym_id,
            "location": event.location,
            "checkin_code": secrets.token_urlsafe(8),
        }
        for s in starts
    ]
    stmt = (
        insert(EventOccurrence)
        .values(rows)
        .on_conflict_do_nothing(index_elements=["event_id", "original_starts_at"])
    )
    result = await db.execute(stmt)
    return result.rowcount or 0


async def materialize_all(db: AsyncSession) -> int:
    """Job diário: estende a janela de todos os eventos recorrentes publicados."""
    events = await db.scalars(
        select(Event).where(Event.status == EventStatus.PUBLISHED, Event.rrule.is_not(None))
    )
    total = 0
    for event in events:
        total += await materialize(db, event)
    await db.commit()
    return total


async def finish_past_occurrences(db: AsyncSession) -> int:
    result = await db.execute(
        update(EventOccurrence)
        .where(
            EventOccurrence.status == OccurrenceStatus.SCHEDULED,
            EventOccurrence.ends_at < _now(),
        )
        .values(status=OccurrenceStatus.FINISHED)
    )
    await db.commit()
    return result.rowcount or 0


async def _reloaded(db: AsyncSession, event: Event) -> Event:
    """Recarrega colunas e relações (gym, modalidades, equipamentos) após o commit."""
    await db.refresh(event)
    return event


async def list_gym_events(db: AsyncSession, gym: Gym, viewer: User) -> list[Event]:
    stmt = select(Event).where(Event.gym_id == gym.id).order_by(Event.first_starts_at)
    if gym.owner_user_id != viewer.id:
        stmt = stmt.where(Event.status == EventStatus.PUBLISHED)
    return list(await db.scalars(stmt))


async def upcoming(db: AsyncSession, event: Event, limit: int = 8) -> list[EventOccurrence]:
    stmt = (
        select(EventOccurrence)
        .where(EventOccurrence.event_id == event.id, EventOccurrence.ends_at >= _now())
        .order_by(EventOccurrence.starts_at)
        .limit(limit)
    )
    return list(await db.scalars(stmt))


def equipment_out(event: Event) -> list[EventEquipmentOut]:
    return [
        EventEquipmentOut(item=EquipmentOut.model_validate(e.item), is_required=e.is_required)
        for e in sorted(event.equipment, key=lambda e: (not e.is_required, e.equipment_id))
    ]


def event_out(event: Event, upcoming_occ: list[EventOccurrence] | None = None) -> EventOut:
    local_first = event.first_starts_at.astimezone(ZoneInfo(event.timezone))
    return EventOut(
        id=event.id,
        gym=gym_brief(event.gym),
        title=event.title,
        description=event.description,
        training_type=event.training_type,
        level=event.level,
        access_mode=event.access_mode,
        price_type=event.price_type,
        price_cents=event.price_cents,
        capacity=event.capacity,
        safety_notes=event.safety_notes,
        modalities=[ModalityBrief.model_validate(m) for m in event.modalities],
        equipment=equipment_out(event),
        location=to_latlng(event.location),
        address_override=event.address_override,
        timezone=event.timezone,
        start_date=local_first.date(),
        start_time=local_first.time().replace(tzinfo=None),
        duration_minutes=event.duration_minutes,
        recurrence=recurrence.parse_rrule(event.rrule, event.recurrence_until),
        status=event.status,
        published_at=event.published_at,
        upcoming_occurrences=[
            OccurrenceBrief(
                id=o.id,
                starts_at=o.starts_at,
                ends_at=o.ends_at,
                status=o.status,
                confirmed_count=o.confirmed_count,
            )
            for o in (upcoming_occ or [])
        ],
    )


# --- Ocorrências individuais -------------------------------------------------


async def get_occurrence(db: AsyncSession, occurrence_id: uuid.UUID) -> EventOccurrence:
    occ = await db.get(EventOccurrence, occurrence_id)
    if occ is None or occ.event.status == EventStatus.DRAFT:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Treino não encontrado")
    return occ


async def get_owned_occurrence(
    db: AsyncSession, occurrence_id: uuid.UUID, user: User
) -> EventOccurrence:
    occ = await get_occurrence(db, occurrence_id)
    if not is_owner(occ.event, user):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Você não gerencia este treino")
    return occ


async def cancel_occurrence(
    db: AsyncSession, occ: EventOccurrence, reason: str | None
) -> EventOccurrence:
    if occ.status != OccurrenceStatus.SCHEDULED:
        raise HTTPException(status.HTTP_409_CONFLICT, "Este treino não está agendado")
    occ.status = OccurrenceStatus.CANCELLED
    occ.cancel_reason = reason
    users = await notifications.attendee_user_ids(db, [occ.id])
    await notifications.notify(
        db,
        users,
        NotificationType.OCCURRENCE_CANCELLED,
        f"Treino cancelado: {occ.event.title}",
        f"{notifications.when_pt(occ.starts_at, occ.event.timezone)}"
        + (f" • {reason}" if reason else ""),
        {"occurrence_id": occ.id, "event_id": occ.event_id},
    )
    await db.commit()
    return occ


async def reschedule_occurrence(
    db: AsyncSession, occ: EventOccurrence, data: OccurrenceReschedule
) -> EventOccurrence:
    if occ.status != OccurrenceStatus.SCHEDULED:
        raise HTTPException(status.HTTP_409_CONFLICT, "Este treino não está agendado")
    starts = recurrence.local_to_utc(data.start_date, data.start_time, occ.event.timezone)
    if starts < _now():
        raise _unprocessable("A nova data já passou")
    clash = await db.scalar(
        select(
            exists().where(
                EventOccurrence.event_id == occ.event_id,
                EventOccurrence.starts_at == starts,
                EventOccurrence.id != occ.id,
            )
        )
    )
    if clash:
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe um treino neste horário")
    minutes = data.duration_minutes or occ.event.duration_minutes
    occ.starts_at = starts
    occ.ends_at = starts + timedelta(minutes=minutes)
    occ.is_exception = True
    occ.reminder_sent_at = None
    users = await notifications.attendee_user_ids(db, [occ.id])
    await notifications.notify(
        db,
        users,
        NotificationType.EVENT_UPDATED,
        f"Treino remarcado: {occ.event.title}",
        f"Nova data: {notifications.when_pt(starts, occ.event.timezone)}",
        {"occurrence_id": occ.id, "event_id": occ.event_id},
    )
    await db.commit()
    return occ
