import uuid
from datetime import UTC, datetime, timedelta
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select

from app.core.config import settings
from app.core.deps import DB, CurrentUser, GymUser
from app.models import EventOccurrence
from app.models.enums import AccessMode, PriceType, SkillLevel, TrainingType
from app.repositories import occurrences as repo
from app.schemas.event import (
    MapPin,
    OccurrenceCancel,
    OccurrenceDetailOut,
    OccurrenceOut,
    OccurrenceReschedule,
)
from app.services import events
from app.services.geo import geog_point
from app.services.occurrences import group_pins, occurrence_detail_out, occurrence_out

router = APIRouter(prefix="/occurrences", tags=["occurrences"])


def _filters(
    lat: float | None = Query(None, ge=-90, le=90),
    lng: float | None = Query(None, ge=-180, le=180),
    radius_km: float = Query(25, gt=0, le=settings.max_search_radius_km),
    bbox: str | None = Query(
        None, description="Área visível do mapa: min_lng,min_lat,max_lng,max_lat"
    ),
    date_from: datetime | None = Query(None, description="Padrão: agora"),
    date_to: datetime | None = Query(None, description="Padrão: date_from + 14 dias"),
    modality_ids: list[int] = Query([]),
    training_types: list[TrainingType] = Query([]),
    levels: list[SkillLevel] = Query([]),
    price_type: PriceType | None = None,
    access_mode: AccessMode | None = None,
    shift: repo.Shift | None = None,
    tz: str = Query(settings.default_timezone, description="Fuso do usuário (turno)"),
    gym_id: uuid.UUID | None = None,
) -> repo.OccurrenceFilters:
    if (lat is None) != (lng is None):
        raise HTTPException(422, "Envie lat e lng juntos")
    if lat is None and bbox is None and gym_id is None:
        raise HTTPException(422, "Envie lat/lng, bbox ou gym_id")
    parsed_bbox = None
    if bbox:
        try:
            parsed_bbox = tuple(float(v) for v in bbox.split(","))
            assert len(parsed_bbox) == 4
        except (ValueError, AssertionError):
            raise HTTPException(422, "bbox inválido") from None
    try:
        ZoneInfo(tz)
    except Exception:
        raise HTTPException(422, "Fuso inválido") from None
    start = date_from or datetime.now(UTC)
    if start.tzinfo is None:
        start = start.replace(tzinfo=ZoneInfo(tz))
    end = date_to or start + timedelta(days=settings.default_search_days)
    if end.tzinfo is None:
        end = end.replace(tzinfo=ZoneInfo(tz))
    if end <= start or end - start > timedelta(days=settings.occurrence_horizon_days):
        raise HTTPException(422, "Período inválido")
    return repo.OccurrenceFilters(
        date_from=start,
        date_to=end,
        lat=lat,
        lng=lng,
        radius_m=radius_km * 1000 if lat is not None and bbox is None else None,
        bbox=parsed_bbox,
        modality_ids=modality_ids,
        training_types=training_types,
        levels=levels,
        price_type=price_type,
        access_mode=access_mode,
        shift=shift,
        timezone=tz,
        gym_id=str(gym_id) if gym_id else None,
    )


Filters = Annotated[repo.OccurrenceFilters, Depends(_filters)]


@router.get("/search", response_model=list[OccurrenceOut], summary="Agenda (lista por horário)")
async def search(
    f: Filters,
    db: DB,
    _: CurrentUser,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
):
    rows = await repo.search(db, f, limit=limit, offset=offset)
    return [occurrence_out(occ, dist) for occ, dist in rows]


@router.get("/map", response_model=list[MapPin], summary="Pins do mapa (um por academia)")
async def map_pins(f: Filters, db: DB, _: CurrentUser):
    rows = await repo.search(db, f, limit=1000)
    return group_pins(rows)


@router.get("/{occurrence_id}", response_model=OccurrenceDetailOut)
async def get_occurrence(
    occurrence_id: uuid.UUID,
    db: DB,
    _: CurrentUser,
    lat: float | None = Query(None, ge=-90, le=90),
    lng: float | None = Query(None, ge=-180, le=180),
):
    occ = await events.get_occurrence(db, occurrence_id)
    distance = None
    if lat is not None and lng is not None:
        distance = await db.scalar(
            select(func.ST_Distance(EventOccurrence.location, geog_point(lat, lng))).where(
                EventOccurrence.id == occ.id
            )
        )
    return occurrence_detail_out(occ, distance)


@router.post("/{occurrence_id}/cancel", response_model=OccurrenceOut)
async def cancel_occurrence(
    occurrence_id: uuid.UUID, data: OccurrenceCancel, user: GymUser, db: DB
):
    occ = await events.get_owned_occurrence(db, occurrence_id, user)
    return occurrence_out(await events.cancel_occurrence(db, occ, data.reason))


@router.patch("/{occurrence_id}", response_model=OccurrenceOut)
async def reschedule_occurrence(
    occurrence_id: uuid.UUID, data: OccurrenceReschedule, user: GymUser, db: DB
):
    occ = await events.get_owned_occurrence(db, occurrence_id, user)
    return occurrence_out(await events.reschedule_occurrence(db, occ, data))
