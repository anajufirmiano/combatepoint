"""Dispositivos de push, áreas de alerta e caixa de entrada do usuário."""

import base64
import uuid
from datetime import UTC, datetime

from fastapi import HTTPException, status
from sqlalchemy import and_, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models import Notification, NotificationArea, PushDevice, User
from app.schemas.notification import (
    NotificationAreaIn,
    NotificationAreaOut,
    NotificationAreaUpdate,
    NotificationOut,
    NotificationPage,
    PushDeviceIn,
)
from app.services import catalog
from app.services.geo import to_latlng, to_wkt_point

# --- Dispositivos -------------------------------------------------------------


async def register_device(db: AsyncSession, user: User, data: PushDeviceIn) -> None:
    device = await db.scalar(
        select(PushDevice).where(PushDevice.expo_push_token == data.expo_push_token)
    )
    if device is None:
        device = PushDevice(expo_push_token=data.expo_push_token, user_id=user.id)
        db.add(device)
    device.user_id = user.id  # o aparelho pode trocar de conta
    device.platform = data.platform
    device.last_seen_at = datetime.now(UTC)
    await db.commit()


async def unregister_device(db: AsyncSession, user: User, token: str) -> None:
    device = await db.scalar(
        select(PushDevice).where(PushDevice.expo_push_token == token, PushDevice.user_id == user.id)
    )
    if device is not None:
        await db.delete(device)
        await db.commit()


# --- Áreas de alerta ------------------------------------------------------------


def area_out(area: NotificationArea) -> NotificationAreaOut:
    return NotificationAreaOut(
        id=area.id,
        label=area.label,
        center=to_latlng(area.center),
        radius_km=area.radius_m / 1000,
        modality_ids=list(area.modality_ids),
        training_types=list(area.training_types),
        is_active=area.is_active,
    )


async def list_areas(db: AsyncSession, user: User) -> list[NotificationArea]:
    return list(
        await db.scalars(
            select(NotificationArea)
            .where(NotificationArea.user_id == user.id)
            .order_by(NotificationArea.created_at)
        )
    )


async def create_area(db: AsyncSession, user: User, data: NotificationAreaIn) -> NotificationArea:
    count = await db.scalar(select(func.count()).where(NotificationArea.user_id == user.id))
    if count >= settings.max_notification_areas:
        raise HTTPException(
            status.HTTP_409_CONFLICT, f"Limite de {settings.max_notification_areas} áreas"
        )
    if data.modality_ids:
        await catalog.load_modalities(db, data.modality_ids)
    area = NotificationArea(
        user_id=user.id,
        label=data.label,
        center=to_wkt_point(data.center),
        radius_m=round(data.radius_km * 1000),
        modality_ids=sorted(set(data.modality_ids)),
        training_types=list(dict.fromkeys(data.training_types)),
        is_active=data.is_active,
    )
    db.add(area)
    await db.commit()
    await db.refresh(area)
    return area


async def get_own_area(db: AsyncSession, user: User, area_id: uuid.UUID) -> NotificationArea:
    area = await db.get(NotificationArea, area_id)
    if area is None or area.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Área não encontrada")
    return area


async def update_area(
    db: AsyncSession, area: NotificationArea, data: NotificationAreaUpdate
) -> NotificationArea:
    changes = data.model_dump(exclude_unset=True)
    if "center" in changes and data.center is not None:
        area.center = to_wkt_point(data.center)
    if changes.get("radius_km") is not None:
        area.radius_m = round(data.radius_km * 1000)
    if changes.get("modality_ids") is not None:
        if data.modality_ids:
            await catalog.load_modalities(db, data.modality_ids)
        area.modality_ids = sorted(set(data.modality_ids))
    if changes.get("training_types") is not None:
        area.training_types = list(dict.fromkeys(data.training_types))
    if "label" in changes:
        area.label = data.label
    if changes.get("is_active") is not None:
        area.is_active = data.is_active
    await db.commit()
    await db.refresh(area)  # recarrega a coluna gerada `coverage`
    return area


async def delete_area(db: AsyncSession, area: NotificationArea) -> None:
    await db.delete(area)
    await db.commit()


# --- Caixa de entrada -----------------------------------------------------------


async def unread_count(db: AsyncSession, user: User) -> int:
    return await db.scalar(
        select(func.count()).where(Notification.user_id == user.id, Notification.read_at.is_(None))
    )


def _cursor(n: Notification) -> str:
    return base64.urlsafe_b64encode(f"{n.created_at.isoformat()}|{n.id}".encode()).decode()


async def list_notifications(
    db: AsyncSession, user: User, cursor: str | None, limit: int
) -> NotificationPage:
    stmt = (
        select(Notification)
        .where(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc(), Notification.id.desc())
        .limit(limit + 1)
    )
    if cursor:
        try:
            created, nid = base64.urlsafe_b64decode(cursor.encode()).decode().split("|")
            created_at, nid = datetime.fromisoformat(created), uuid.UUID(nid)
        except (ValueError, UnicodeDecodeError):
            raise HTTPException(422, "Cursor inválido") from None
        stmt = stmt.where(
            or_(
                Notification.created_at < created_at,
                and_(Notification.created_at == created_at, Notification.id < nid),
            )
        )
    rows = list(await db.scalars(stmt))
    items = [
        NotificationOut(
            id=n.id,
            type=n.type,
            title=n.title,
            body=n.body,
            data=n.data,
            read_at=n.read_at,
            created_at=n.created_at,
        )
        for n in rows[:limit]
    ]
    return NotificationPage(
        items=items,
        next_cursor=_cursor(rows[limit - 1]) if len(rows) > limit else None,
        unread_count=await unread_count(db, user),
    )


async def mark_read(db: AsyncSession, user: User, ids: list[uuid.UUID], all_: bool) -> int:
    stmt = (
        update(Notification)
        .where(Notification.user_id == user.id, Notification.read_at.is_(None))
        .values(read_at=datetime.now(UTC))
    )
    if not all_:
        if not ids:
            return 0
        stmt = stmt.where(Notification.id.in_(ids))
    result = await db.execute(stmt)
    await db.commit()
    return result.rowcount or 0
