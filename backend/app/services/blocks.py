import uuid

from sqlalchemy import exists, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import UserBlock


async def blocked_user_ids(db: AsyncSession, user_id: uuid.UUID) -> set[uuid.UUID]:
    """Usuários que este usuário bloqueou ou que o bloquearam (o bloqueio vale nos dois lados)."""
    rows = await db.execute(
        select(UserBlock.blocker_id, UserBlock.blocked_id).where(
            or_(UserBlock.blocker_id == user_id, UserBlock.blocked_id == user_id)
        )
    )
    return {b if a == user_id else a for a, b in rows.all()}


async def is_blocked_between(db: AsyncSession, a: uuid.UUID, b: uuid.UUID) -> bool:
    return bool(
        await db.scalar(
            select(
                exists().where(
                    or_(
                        (UserBlock.blocker_id == a) & (UserBlock.blocked_id == b),
                        (UserBlock.blocker_id == b) & (UserBlock.blocked_id == a),
                    )
                )
            )
        )
    )
