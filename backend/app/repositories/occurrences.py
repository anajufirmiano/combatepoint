"""Consulta principal do app: treinos por raio/área, período e filtros (mapa e agenda)."""

from dataclasses import dataclass, field
from datetime import datetime
from typing import Literal

from sqlalchemy import Select, exists, extract, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import contains_eager

from app.models import Event, EventOccurrence, Gym, event_modalities
from app.models.enums import (
    AccessMode,
    EventStatus,
    OccurrenceStatus,
    PriceType,
    SkillLevel,
    TrainingType,
)
from app.services.geo import geog_point

Shift = Literal["morning", "afternoon", "evening"]
SHIFT_HOURS: dict[str, tuple[int, int]] = {
    "morning": (5, 12),
    "afternoon": (12, 18),
    "evening": (18, 24),
}


@dataclass
class OccurrenceFilters:
    date_from: datetime
    date_to: datetime
    lat: float | None = None
    lng: float | None = None
    radius_m: float | None = None
    bbox: tuple[float, float, float, float] | None = None  # min_lng, min_lat, max_lng, max_lat
    modality_ids: list[int] = field(default_factory=list)
    training_types: list[TrainingType] = field(default_factory=list)
    levels: list[SkillLevel] = field(default_factory=list)
    price_type: PriceType | None = None
    access_mode: AccessMode | None = None
    shift: Shift | None = None
    timezone: str = "America/Sao_Paulo"
    gym_id: str | None = None


def build_query(f: OccurrenceFilters) -> Select:
    distance = (
        func.ST_Distance(EventOccurrence.location, geog_point(f.lat, f.lng))
        if f.lat is not None and f.lng is not None
        else None
    )
    cols = [EventOccurrence]
    if distance is not None:
        cols.append(distance.label("distance_m"))

    stmt = (
        select(*cols)
        .join(EventOccurrence.event)
        .join(Gym, Gym.id == Event.gym_id)
        .options(contains_eager(EventOccurrence.event).contains_eager(Event.gym))
        .where(
            EventOccurrence.status == OccurrenceStatus.SCHEDULED,
            Event.status == EventStatus.PUBLISHED,
            EventOccurrence.ends_at > f.date_from,
            EventOccurrence.starts_at < f.date_to,
        )
    )

    if f.bbox is not None:
        envelope = func.ST_MakeEnvelope(*f.bbox, 4326)
        stmt = stmt.where(func.ST_Intersects(EventOccurrence.location, func.Geography(envelope)))
    elif distance is not None and f.radius_m is not None:
        stmt = stmt.where(
            func.ST_DWithin(EventOccurrence.location, geog_point(f.lat, f.lng), f.radius_m)
        )

    if f.modality_ids:
        stmt = stmt.where(
            exists().where(
                event_modalities.c.event_id == Event.id,
                event_modalities.c.modality_id.in_(f.modality_ids),
            )
        )
    if f.training_types:
        stmt = stmt.where(Event.training_type.in_(f.training_types))
    if f.levels:
        stmt = stmt.where(Event.level.in_([*f.levels, SkillLevel.ALL_LEVELS]))
    if f.price_type:
        stmt = stmt.where(Event.price_type == f.price_type)
    if f.access_mode:
        stmt = stmt.where(Event.access_mode == f.access_mode)
    if f.gym_id:
        stmt = stmt.where(EventOccurrence.gym_id == f.gym_id)
    if f.shift:
        start_h, end_h = SHIFT_HOURS[f.shift]
        local_hour = extract("hour", func.timezone(f.timezone, EventOccurrence.starts_at))
        stmt = stmt.where(local_hour >= start_h, local_hour < end_h)

    order = [EventOccurrence.starts_at]
    if distance is not None:
        order.append(distance)
    return stmt.order_by(*order)


async def search(
    db: AsyncSession, f: OccurrenceFilters, *, limit: int, offset: int = 0
) -> list[tuple[EventOccurrence, float | None]]:
    rows = (await db.execute(build_query(f).limit(limit).offset(offset))).all()
    if f.lat is None or f.lng is None:
        return [(row[0], None) for row in rows]
    return [(row[0], row[1]) for row in rows]
