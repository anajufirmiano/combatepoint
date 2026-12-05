"""Moderação (denúncia e bloqueio) e exclusão de conta."""

import contextlib
import logging
import uuid
from datetime import UTC, datetime

from fastapi import HTTPException, status
from sqlalchemy import delete, func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.security import verify_password
from app.models import (
    AthleteProfile,
    Attendance,
    ContentReport,
    Event,
    EventOccurrence,
    GalleryPhoto,
    Gym,
    MediaAsset,
    PushDevice,
    User,
    UserBlock,
)
from app.models.enums import AttendanceStatus, ReportTargetType
from app.schemas.moderation import ReportIn
from app.services.mailer import send_email
from app.services.storage import get_storage

log = logging.getLogger("combatspot.moderation")

_TARGETS = {
    ReportTargetType.PHOTO: GalleryPhoto,
    ReportTargetType.GYM: Gym,
    ReportTargetType.EVENT: Event,
    ReportTargetType.USER: User,
}


async def report(db: AsyncSession, reporter: User, data: ReportIn) -> ContentReport:
    # Denúncia de algo que não existe só enche a fila de moderação
    if await db.get(_TARGETS[data.target_type], data.target_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Conteúdo denunciado não encontrado")
    item = ContentReport(
        reporter_id=reporter.id,
        target_type=data.target_type,
        target_id=data.target_id,
        reason=data.reason,
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    return item


def moderation_inbox() -> str:
    return settings.moderation_email or settings.privacy_contact_email


async def notify_moderation(item: ContentReport) -> None:
    """Avisa a moderação por e-mail a cada denúncia (sem dados de quem denunciou)."""
    labels = {"photo": "foto", "gym": "academia", "event": "treino", "user": "usuário"}
    body = (
        f"Nova denúncia no CombatePoint.\n\n"
        f"Tipo: {labels.get(item.target_type.value, item.target_type.value)}\n"
        f"ID do conteúdo: {item.target_id}\n"
        f"Motivo: {item.reason}\n"
        f"ID da denúncia: {item.id}\n\n"
        "Analise e, se violar os Termos ou direitos de terceiros, remova o conteúdo."
    )
    if not await send_email(moderation_inbox(), "[CombatePoint] Nova denúncia", body):
        log.warning("denúncia %s sem aviso por e-mail à moderação", item.id)


async def block(db: AsyncSession, user: User, target_id: uuid.UUID) -> None:
    if target_id == user.id:
        raise HTTPException(422, "Você não pode bloquear a si mesmo")
    if await db.get(User, target_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Usuário não encontrado")
    await db.execute(
        insert(UserBlock).values(blocker_id=user.id, blocked_id=target_id).on_conflict_do_nothing()
    )
    await db.commit()


async def unblock(db: AsyncSession, user: User, target_id: uuid.UUID) -> None:
    await db.execute(
        delete(UserBlock).where(UserBlock.blocker_id == user.id, UserBlock.blocked_id == target_id)
    )
    await db.commit()


async def list_blocks(db: AsyncSession, user: User) -> list[tuple[UserBlock, str | None]]:
    """Bloqueios feitos pelo usuário, com o nome do atleta ou da academia bloqueada."""
    gym_name = (
        select(Gym.name)
        .where(Gym.owner_user_id == UserBlock.blocked_id)
        .order_by(Gym.created_at)
        .limit(1)
        .scalar_subquery()
    )
    name = func.coalesce(AthleteProfile.full_name, gym_name)
    rows = await db.execute(
        select(UserBlock, name)
        .outerjoin(AthleteProfile, AthleteProfile.user_id == UserBlock.blocked_id)
        .where(UserBlock.blocker_id == user.id)
        .order_by(UserBlock.created_at.desc())
    )
    return [(b, n) for b, n in rows.all()]


async def delete_account(db: AsyncSession, user: User, password: str) -> None:
    """Apaga a conta e tudo o que pertence a ela (perfil, academias, eventos, fotos)."""
    if not verify_password(password, user.password_hash):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Senha incorreta")

    # Libera as vagas que o atleta ocupava em treinos futuros
    confirmed = select(Attendance.occurrence_id).where(
        Attendance.athlete_id == user.id, Attendance.status == AttendanceStatus.CONFIRMED
    )
    await db.execute(
        update(EventOccurrence)
        .where(
            EventOccurrence.id.in_(confirmed),
            EventOccurrence.starts_at > datetime.now(UTC),
        )
        .values(confirmed_count=EventOccurrence.confirmed_count - 1)
    )
    keys = list(
        await db.scalars(select(MediaAsset.storage_key).where(MediaAsset.owner_user_id == user.id))
    )
    await db.execute(delete(PushDevice).where(PushDevice.user_id == user.id))
    await db.execute(delete(User).where(User.id == user.id))  # o resto vai em cascata
    await db.commit()

    storage = get_storage()
    for key in keys:
        # arquivo órfão no storage não impede a exclusão da conta
        with contextlib.suppress(Exception):
            await storage.delete(key)
