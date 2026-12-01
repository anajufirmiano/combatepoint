from datetime import UTC, datetime, timedelta

from fastapi import HTTPException, status
from sqlalchemy import exists, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.security import (
    create_access_token,
    hash_password,
    hash_refresh_token,
    new_refresh_token,
    verify_password,
)
from app.models import AthleteProfile, Gym, RefreshToken, User
from app.models.enums import UserRole
from app.schemas.auth import AuthOut, LoginIn, RegisterIn, TokenPair, UserOut


async def profile_completed(db: AsyncSession, user: User) -> bool:
    if user.role == UserRole.ATHLETE:
        stmt = select(exists().where(AthleteProfile.user_id == user.id))
    else:
        stmt = select(exists().where(Gym.owner_user_id == user.id))
    return bool(await db.scalar(stmt))


async def user_out(db: AsyncSession, user: User) -> UserOut:
    return UserOut(
        id=user.id,
        email=user.email,
        role=user.role,
        profile_completed=await profile_completed(db, user),
    )


async def _issue_tokens(db: AsyncSession, user: User) -> TokenPair:
    raw, digest = new_refresh_token()
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=digest,
            expires_at=datetime.now(UTC) + timedelta(days=settings.refresh_token_ttl_days),
        )
    )
    return TokenPair(
        access_token=create_access_token(user.id, user.role.value),
        refresh_token=raw,
        expires_in=settings.access_token_ttl_minutes * 60,
    )


async def register(db: AsyncSession, data: RegisterIn) -> AuthOut:
    taken = await db.scalar(select(exists().where(User.email == data.email)))
    if taken:
        raise HTTPException(status.HTTP_409_CONFLICT, "E-mail já cadastrado")
    user = User(email=data.email, password_hash=hash_password(data.password), role=data.role)
    db.add(user)
    await db.flush()
    tokens = await _issue_tokens(db, user)
    await db.commit()
    return AuthOut(**tokens.model_dump(), user=await user_out(db, user))


async def login(db: AsyncSession, data: LoginIn) -> AuthOut:
    user = await db.scalar(select(User).where(User.email == data.email))
    if user is None or not verify_password(data.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "E-mail ou senha inválidos")
    if not user.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Conta desativada")
    user.last_login_at = datetime.now(UTC)
    tokens = await _issue_tokens(db, user)
    await db.commit()
    return AuthOut(**tokens.model_dump(), user=await user_out(db, user))


async def refresh(db: AsyncSession, raw_token: str) -> TokenPair:
    """Rotaciona o refresh token. Reuso de um token já revogado derruba todas as sessões."""
    invalid = HTTPException(status.HTTP_401_UNAUTHORIZED, "Refresh token inválido")
    token = await db.scalar(
        select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(raw_token))
    )
    if token is None:
        raise invalid
    now = datetime.now(UTC)
    if token.revoked_at is not None:
        await db.execute(
            update(RefreshToken)
            .where(RefreshToken.user_id == token.user_id, RefreshToken.revoked_at.is_(None))
            .values(revoked_at=now)
        )
        await db.commit()
        raise invalid
    if token.expires_at <= now:
        raise invalid
    user = await db.get(User, token.user_id)
    if user is None or not user.is_active:
        raise invalid
    token.revoked_at = now
    pair = await _issue_tokens(db, user)
    await db.commit()
    return pair


async def logout(db: AsyncSession, raw_token: str) -> None:
    await db.execute(
        update(RefreshToken)
        .where(
            RefreshToken.token_hash == hash_refresh_token(raw_token),
            RefreshToken.revoked_at.is_(None),
        )
        .values(revoked_at=datetime.now(UTC))
    )
    await db.commit()
