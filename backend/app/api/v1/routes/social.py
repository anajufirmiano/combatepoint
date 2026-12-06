"""Favoritos, notificações, moderação e conta."""

import uuid

from fastapi import APIRouter, BackgroundTasks, Query, status

from app.core.deps import DB, AthleteUser, CurrentUser
from app.core.rate_limit import hit
from app.schemas.event import FavoriteGymOut
from app.schemas.moderation import BlockIn, BlockOut, DeleteAccountIn, ReportIn, ReportOut
from app.schemas.notification import (
    MarkReadIn,
    NotificationAreaIn,
    NotificationAreaOut,
    NotificationAreaUpdate,
    NotificationPage,
    PushDeviceDelete,
    PushDeviceIn,
    UnreadCount,
)
from app.services import account, favorites, gyms, inbox

router = APIRouter()

# --- Favoritos -----------------------------------------------------------------


@router.put("/gyms/{gym_id}/favorite", status_code=status.HTTP_204_NO_CONTENT, tags=["favorites"])
async def favorite(gym_id: uuid.UUID, user: AthleteUser, db: DB):
    await favorites.add(db, user, await gyms.get_gym(db, gym_id))


@router.delete(
    "/gyms/{gym_id}/favorite", status_code=status.HTTP_204_NO_CONTENT, tags=["favorites"]
)
async def unfavorite(gym_id: uuid.UUID, user: AthleteUser, db: DB):
    await favorites.remove(db, user, await gyms.get_gym(db, gym_id))


@router.get("/me/favorites", response_model=list[FavoriteGymOut], tags=["favorites"])
async def my_favorites(user: AthleteUser, db: DB):
    return await favorites.list_favorites(db, user)


# --- Push e notificações ---------------------------------------------------------


@router.post("/me/push-devices", status_code=status.HTTP_204_NO_CONTENT, tags=["notifications"])
async def register_device(data: PushDeviceIn, user: CurrentUser, db: DB):
    await inbox.register_device(db, user, data)


@router.delete("/me/push-devices", status_code=status.HTTP_204_NO_CONTENT, tags=["notifications"])
async def unregister_device(data: PushDeviceDelete, user: CurrentUser, db: DB):
    await inbox.unregister_device(db, user, data.expo_push_token)


@router.get(
    "/me/notification-areas", response_model=list[NotificationAreaOut], tags=["notifications"]
)
async def list_areas(user: CurrentUser, db: DB):
    return [inbox.area_out(a) for a in await inbox.list_areas(db, user)]


@router.post(
    "/me/notification-areas",
    response_model=NotificationAreaOut,
    status_code=status.HTTP_201_CREATED,
    tags=["notifications"],
)
async def create_area(data: NotificationAreaIn, user: CurrentUser, db: DB):
    return inbox.area_out(await inbox.create_area(db, user, data))


@router.patch(
    "/me/notification-areas/{area_id}", response_model=NotificationAreaOut, tags=["notifications"]
)
async def update_area(area_id: uuid.UUID, data: NotificationAreaUpdate, user: CurrentUser, db: DB):
    area = await inbox.get_own_area(db, user, area_id)
    return inbox.area_out(await inbox.update_area(db, area, data))


@router.delete(
    "/me/notification-areas/{area_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["notifications"],
)
async def delete_area(area_id: uuid.UUID, user: CurrentUser, db: DB):
    await inbox.delete_area(db, await inbox.get_own_area(db, user, area_id))


@router.get("/me/notifications", response_model=NotificationPage, tags=["notifications"])
async def list_notifications(
    user: CurrentUser, db: DB, cursor: str | None = None, limit: int = Query(30, ge=1, le=100)
):
    return await inbox.list_notifications(db, user, cursor, limit)


@router.get("/me/notifications/unread-count", response_model=UnreadCount, tags=["notifications"])
async def unread(user: CurrentUser, db: DB):
    return UnreadCount(unread_count=await inbox.unread_count(db, user))


@router.post("/me/notifications/read", response_model=UnreadCount, tags=["notifications"])
async def mark_read(data: MarkReadIn, user: CurrentUser, db: DB):
    await inbox.mark_read(db, user, data.ids, data.all)
    return UnreadCount(unread_count=await inbox.unread_count(db, user))


# --- Moderação e conta -------------------------------------------------------------


@router.post(
    "/reports",
    response_model=ReportOut,
    status_code=status.HTTP_201_CREATED,
    tags=["moderation"],
)
async def report(data: ReportIn, user: CurrentUser, db: DB, background: BackgroundTasks):
    hit(f"report:user:{user.id}", 20, 3600)
    item = await account.report(db, user, data)
    background.add_task(account.notify_moderation, item)
    return ReportOut(id=item.id, status=item.status.value, created_at=item.created_at)


@router.get("/me/blocks", response_model=list[BlockOut], tags=["moderation"])
async def list_blocks(user: CurrentUser, db: DB):
    return [
        BlockOut(user_id=b.blocked_id, name=name, created_at=b.created_at)
        for b, name in await account.list_blocks(db, user)
    ]


@router.post("/me/blocks", status_code=status.HTTP_204_NO_CONTENT, tags=["moderation"])
async def block(data: BlockIn, user: CurrentUser, db: DB):
    await account.block(db, user, data.user_id)


@router.delete("/me/blocks/{user_id}", status_code=status.HTTP_204_NO_CONTENT, tags=["moderation"])
async def unblock(user_id: uuid.UUID, user: CurrentUser, db: DB):
    await account.unblock(db, user, user_id)


@router.post(
    "/me/delete",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["me"],
    summary="Excluir minha conta (exige a senha)",
)
async def delete_me(data: DeleteAccountIn, user: CurrentUser, db: DB):
    hit(f"delete:user:{user.id}", 5, 900)  # freia adivinhação de senha com token roubado
    await account.delete_account(db, user, data.password)
