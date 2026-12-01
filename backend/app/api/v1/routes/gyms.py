import uuid

from fastapi import APIRouter, Query, status

from app.core.config import settings
from app.core.deps import DB, CurrentUser, GymUser
from app.schemas.event import EventCreate, EventOut
from app.schemas.gym import GymCreate, GymNearbyOut, GymOut, GymUpdate
from app.services import events, gyms

router = APIRouter(prefix="/gyms", tags=["gyms"])


@router.post("", response_model=GymOut, status_code=status.HTTP_201_CREATED)
async def create_gym(data: GymCreate, user: GymUser, db: DB):
    return gyms.gym_out(await gyms.create_gym(db, user, data))


@router.get("/nearby", response_model=list[GymNearbyOut])
async def nearby_gyms(
    db: DB,
    _: CurrentUser,
    lat: float = Query(ge=-90, le=90),
    lng: float = Query(ge=-180, le=180),
    radius_km: float = Query(10, gt=0, le=settings.max_search_radius_km),
    q: str | None = Query(None, min_length=2),
    modality_id: int | None = None,
    limit: int = Query(50, ge=1, le=200),
):
    return await gyms.nearby(
        db, lat=lat, lng=lng, radius_m=radius_km * 1000, q=q, modality_id=modality_id, limit=limit
    )


@router.get("/{gym_id}", response_model=GymOut)
async def get_gym(gym_id: uuid.UUID, _: CurrentUser, db: DB):
    return gyms.gym_out(await gyms.get_gym(db, gym_id))


@router.patch("/{gym_id}", response_model=GymOut)
async def update_gym(gym_id: uuid.UUID, data: GymUpdate, user: GymUser, db: DB):
    gym = await gyms.get_owned_gym(db, gym_id, user)
    return gyms.gym_out(await gyms.update_gym(db, gym, data))


@router.post(
    "/{gym_id}/events",
    response_model=EventOut,
    status_code=status.HTTP_201_CREATED,
    tags=["events"],
)
async def create_event(gym_id: uuid.UUID, data: EventCreate, user: GymUser, db: DB):
    gym = await gyms.get_owned_gym(db, gym_id, user)
    event = await events.create_event(db, gym, user, data)
    return events.event_out(event, await events.upcoming(db, event))


@router.get("/{gym_id}/events", response_model=list[EventOut], tags=["events"])
async def list_gym_events(gym_id: uuid.UUID, viewer: CurrentUser, db: DB):
    gym = await gyms.get_gym(db, gym_id)
    return [events.event_out(e) for e in await events.list_gym_events(db, gym, viewer)]
