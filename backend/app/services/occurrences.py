from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Attendance, Event, EventOccurrence, Gym, User
from app.models.enums import AttendanceStatus, EventStatus
from app.schemas.catalog import ModalityBrief
from app.schemas.event import GymAgendaItem, MapPin, OccurrenceDetailOut, OccurrenceOut
from app.services.events import equipment_out
from app.services.geo import to_latlng
from app.services.gyms import full_address, gym_brief, visitor_fee_out


def occurrence_out(occ: EventOccurrence, distance_m: float | None = None) -> OccurrenceOut:
    e = occ.event
    return OccurrenceOut(
        id=occ.id,
        event_id=e.id,
        starts_at=occ.starts_at.astimezone(ZoneInfo(e.timezone)),
        ends_at=occ.ends_at.astimezone(ZoneInfo(e.timezone)),
        status=occ.status,
        is_exception=occ.is_exception,
        cancel_reason=occ.cancel_reason,
        confirmed_count=occ.confirmed_count,
        title=e.title,
        training_type=e.training_type,
        level=e.level,
        access_mode=e.access_mode,
        price_type=e.price_type,
        price_cents=e.price_cents,
        capacity=e.capacity,
        is_recurring=e.is_recurring,
        modalities=[ModalityBrief.model_validate(m) for m in e.modalities],
        gym=gym_brief(e.gym),
        location=to_latlng(occ.location),
        timezone=e.timezone,
        distance_m=round(distance_m, 1) if distance_m is not None else None,
    )


def occurrence_detail_out(occ: EventOccurrence, distance_m: float | None) -> OccurrenceDetailOut:
    e = occ.event
    return OccurrenceDetailOut(
        **occurrence_out(occ, distance_m).model_dump(),
        description=e.description,
        safety_notes=e.safety_notes,
        house_rules=e.gym.house_rules,
        address=e.address_override or full_address(e.gym),
        equipment=equipment_out(e),
        visitor_fee=visitor_fee_out(e.gym),
    )


def group_pins(rows: list[tuple[EventOccurrence, float | None]]) -> list[MapPin]:
    """Agrupa por academia; as linhas já chegam ordenadas por horário."""
    pins: dict = {}
    for occ, dist in rows:
        pin = pins.get(occ.gym_id)
        if pin is None:
            pins[occ.gym_id] = MapPin(
                gym=gym_brief(occ.event.gym),
                distance_m=round(dist, 1) if dist is not None else None,
                occurrences_count=1,
                next_occurrence=occurrence_out(occ, dist),
            )
        else:
            pin.occurrences_count += 1
    return list(pins.values())


async def gym_agenda(db: AsyncSession, owner: User, days: int) -> list[GymAgendaItem]:
    """Próximas datas (inclusive canceladas) das academias do usuário, com pendências."""
    now = datetime.now(UTC)
    occs = list(
        await db.scalars(
            select(EventOccurrence)
            .join(EventOccurrence.event)
            .join(Gym, Gym.id == Event.gym_id)
            .where(
                Gym.owner_user_id == owner.id,
                Event.status == EventStatus.PUBLISHED,
                EventOccurrence.ends_at > now,
                EventOccurrence.starts_at < now + timedelta(days=days),
            )
            .order_by(EventOccurrence.starts_at)
        )
    )
    pending: dict = {}
    if occs:
        rows = await db.execute(
            select(Attendance.occurrence_id, func.count())
            .where(
                Attendance.occurrence_id.in_([o.id for o in occs]),
                Attendance.status == AttendanceStatus.PENDING,
            )
            .group_by(Attendance.occurrence_id)
        )
        pending = dict(rows.all())
    return [
        GymAgendaItem(**occurrence_out(o).model_dump(), pending_count=pending.get(o.id, 0))
        for o in occs
    ]
