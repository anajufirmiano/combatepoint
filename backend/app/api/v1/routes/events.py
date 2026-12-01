import uuid

from fastapi import APIRouter

from app.core.deps import DB, CurrentUser, GymUser
from app.schemas.event import EventOut, EventUpdate
from app.services import events

router = APIRouter(prefix="/events", tags=["events"])


@router.get("/{event_id}", response_model=EventOut)
async def get_event(event_id: uuid.UUID, viewer: CurrentUser, db: DB):
    event = await events.get_visible_event(db, event_id, viewer)
    return events.event_out(event, await events.upcoming(db, event))


@router.patch("/{event_id}", response_model=EventOut)
async def update_event(event_id: uuid.UUID, data: EventUpdate, user: GymUser, db: DB):
    event = await events.get_owned_event(db, event_id, user)
    event = await events.update_event(db, event, data)
    return events.event_out(event, await events.upcoming(db, event))


@router.post("/{event_id}/publish", response_model=EventOut)
async def publish_event(event_id: uuid.UUID, user: GymUser, db: DB):
    event = await events.get_owned_event(db, event_id, user)
    event = await events.publish(db, event)
    return events.event_out(event, await events.upcoming(db, event))


@router.post("/{event_id}/cancel", response_model=EventOut)
async def cancel_event(event_id: uuid.UUID, user: GymUser, db: DB):
    event = await events.get_owned_event(db, event_id, user)
    event = await events.cancel_event(db, event)
    return events.event_out(event, await events.upcoming(db, event))
