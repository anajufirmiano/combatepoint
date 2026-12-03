import base64
import uuid
from datetime import UTC, datetime

from fastapi import HTTPException, status
from sqlalchemy import and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models import (
    AthleteProfile,
    Attendance,
    EventOccurrence,
    GalleryPhoto,
    Gym,
    MediaAsset,
    User,
)
from app.models.enums import (
    AttendanceStatus,
    ContentStatus,
    MediaPurpose,
    NotificationType,
    PhotoKind,
    UserRole,
)
from app.schemas.media import (
    PhotoAuthor,
    PhotoCreate,
    PhotoOut,
    PhotoPage,
    UploadComplete,
    UploadRequest,
    UploadTicket,
)
from app.services import notifications
from app.services.blocks import blocked_user_ids
from app.services.storage import get_storage, media_url

EXTENSIONS = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic"}


# --- Upload ------------------------------------------------------------------


async def request_upload(db: AsyncSession, user: User, data: UploadRequest) -> UploadTicket:
    if data.size_bytes > settings.max_upload_bytes:
        raise HTTPException(422, f"Arquivo maior que {settings.max_upload_bytes // 2**20} MB")
    if (
        data.purpose in (MediaPurpose.GYM_LOGO, MediaPurpose.GYM_COVER)
        and user.role != UserRole.GYM
    ):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Logo e capa são só para academias")
    if data.purpose == MediaPurpose.AVATAR and user.role != UserRole.ATHLETE:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Avatar é só para atletas")
    media_id = uuid.uuid4()
    now = datetime.now(UTC)
    key = f"{data.purpose.value}/{now:%Y/%m}/{media_id}.{EXTENSIONS[data.content_type]}"
    asset = MediaAsset(
        id=media_id,
        owner_user_id=user.id,
        purpose=data.purpose,
        storage_key=key,
        content_type=data.content_type,
        size_bytes=data.size_bytes,
        status=ContentStatus.PENDING_UPLOAD,
    )
    db.add(asset)
    await db.commit()
    ticket = get_storage().presign_upload(key, data.content_type, str(media_id))
    return UploadTicket(
        media_id=media_id,
        upload_url=ticket.url,
        method=ticket.method,
        headers=ticket.headers,
        expires_in=ticket.expires_in,
    )


async def get_own_asset(db: AsyncSession, media_id: uuid.UUID, user: User) -> MediaAsset:
    asset = await db.get(MediaAsset, media_id)
    if asset is None or asset.owner_user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Arquivo não encontrado")
    return asset


async def complete_upload(db: AsyncSession, asset: MediaAsset, data: UploadComplete) -> MediaAsset:
    if asset.status == ContentStatus.ACTIVE:
        return asset
    if asset.status != ContentStatus.PENDING_UPLOAD:
        raise HTTPException(status.HTTP_409_CONFLICT, "Arquivo indisponível")
    stored = await get_storage().head(asset.storage_key)
    if stored is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "O arquivo ainda não foi enviado")
    if stored.size_bytes > settings.max_upload_bytes:
        await get_storage().delete(asset.storage_key)
        asset.status = ContentStatus.REMOVED
        await db.commit()
        raise HTTPException(422, "Arquivo maior que o permitido")
    if stored.content_type and stored.content_type != asset.content_type:
        raise HTTPException(422, "Tipo do arquivo diferente do declarado")
    asset.size_bytes = stored.size_bytes
    asset.width, asset.height = data.width, data.height
    asset.status = ContentStatus.ACTIVE
    await db.commit()
    return asset


async def require_active_asset(
    db: AsyncSession, media_id: uuid.UUID, user: User, purpose: MediaPurpose
) -> MediaAsset:
    asset = await db.get(MediaAsset, media_id)
    if (
        asset is None
        or asset.owner_user_id != user.id
        or asset.purpose != purpose
        or asset.status != ContentStatus.ACTIVE
    ):
        raise HTTPException(422, f"Imagem inválida para {purpose.value}")
    return asset


# --- Galeria -----------------------------------------------------------------


async def _check_mural_quota(
    db: AsyncSession, occurrence_id: uuid.UUID, user: User, adding: int
) -> None:
    """Mural do treino: até N fotos por pessoa (atleta ou academia) em cada treino."""
    already = await db.scalar(
        select(func.count()).where(
            GalleryPhoto.occurrence_id == occurrence_id,
            GalleryPhoto.author_user_id == user.id,
            GalleryPhoto.status == ContentStatus.ACTIVE,
        )
    )
    limit = settings.max_photos_per_user_per_occurrence
    if already + adding > limit:
        left = max(limit - already, 0)
        detail = f"Limite de {limit} fotos por treino"
        if left:
            detail += f": você ainda pode postar {left}"
        raise HTTPException(422, detail)


async def _attach_photos(
    db: AsyncSession,
    user: User,
    data: PhotoCreate,
    *,
    gym_id: uuid.UUID,
    occurrence_id: uuid.UUID | None,
    kind: PhotoKind,
) -> list[GalleryPhoto]:
    if len(set(data.media_ids)) != len(data.media_ids):
        raise HTTPException(422, "Imagem repetida")
    assets = [
        await require_active_asset(db, mid, user, MediaPurpose.GALLERY) for mid in data.media_ids
    ]
    used = await db.scalar(
        select(func.count()).where(GalleryPhoto.media_id.in_([a.id for a in assets]))
    )
    if used:
        raise HTTPException(status.HTTP_409_CONFLICT, "Imagem já publicada")
    if occurrence_id is not None:
        await _check_mural_quota(db, occurrence_id, user, len(assets))
    photos = [
        GalleryPhoto(
            media_id=a.id,
            gym_id=gym_id,
            occurrence_id=occurrence_id,
            author_user_id=user.id,
            kind=kind,
            caption=data.caption,
        )
        for a in assets
    ]
    db.add_all(photos)
    await db.flush()
    return photos


async def post_occurrence_photos(
    db: AsyncSession, occ: EventOccurrence, user: User, data: PhotoCreate
) -> list[GalleryPhoto]:
    """Mural do treino: só a academia anfitriã e atletas com check-in feito."""
    gym = occ.event.gym
    if user.id == gym.owner_user_id:
        photos = await _attach_photos(
            db, user, data, gym_id=gym.id, occurrence_id=occ.id, kind=PhotoKind.OFFICIAL
        )
        recipients = await notifications.attendee_user_ids(
            db, [occ.id], [AttendanceStatus.CONFIRMED], only_checked_in=True
        )
        await notifications.notify(
            db,
            recipients,
            NotificationType.NEW_OFFICIAL_PHOTOS,
            f"Fotos novas do treino: {occ.event.title}",
            gym.name,
            {"occurrence_id": occ.id, "gym_id": gym.id},
        )
    else:
        if user.role != UserRole.ATHLETE:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Só a academia anfitriã ou atletas")
        checked_in = await db.scalar(
            select(Attendance.id).where(
                Attendance.occurrence_id == occ.id,
                Attendance.athlete_id == user.id,
                Attendance.status == AttendanceStatus.CONFIRMED,
                Attendance.checked_in_at.is_not(None),
            )
        )
        if checked_in is None:
            raise HTTPException(
                status.HTTP_403_FORBIDDEN, "Faça check-in no treino para postar no mural"
            )
        photos = await _attach_photos(
            db, user, data, gym_id=gym.id, occurrence_id=occ.id, kind=PhotoKind.ATHLETE
        )
    await db.commit()
    return photos


async def post_gym_photos(db: AsyncSession, gym: Gym, user: User, data: PhotoCreate):
    photos = await _attach_photos(
        db, user, data, gym_id=gym.id, occurrence_id=None, kind=PhotoKind.OFFICIAL
    )
    await db.commit()
    return photos


def _encode_cursor(photo: GalleryPhoto) -> str:
    raw = f"{photo.created_at.isoformat()}|{photo.id}"
    return base64.urlsafe_b64encode(raw.encode()).decode()


def _decode_cursor(cursor: str) -> tuple[datetime, uuid.UUID]:
    try:
        created, pid = base64.urlsafe_b64decode(cursor.encode()).decode().split("|")
        return datetime.fromisoformat(created), uuid.UUID(pid)
    except (ValueError, UnicodeDecodeError):
        raise HTTPException(422, "Cursor inválido") from None


async def list_photos(
    db: AsyncSession,
    viewer: User,
    *,
    gym_id: uuid.UUID | None = None,
    occurrence_id: uuid.UUID | None = None,
    kind: PhotoKind | None = None,
    cursor: str | None = None,
    limit: int = 30,
) -> PhotoPage:
    stmt = (
        select(GalleryPhoto, AthleteProfile, Gym)
        .join(Gym, Gym.id == GalleryPhoto.gym_id)
        .outerjoin(AthleteProfile, AthleteProfile.user_id == GalleryPhoto.author_user_id)
        .where(GalleryPhoto.status == ContentStatus.ACTIVE)
        .order_by(GalleryPhoto.created_at.desc(), GalleryPhoto.id.desc())
        .limit(limit + 1)
    )
    if gym_id is not None:
        stmt = stmt.where(GalleryPhoto.gym_id == gym_id)
    if occurrence_id is not None:
        stmt = stmt.where(GalleryPhoto.occurrence_id == occurrence_id)
    if kind is not None:
        stmt = stmt.where(GalleryPhoto.kind == kind)
    blocked = await blocked_user_ids(db, viewer.id)
    if blocked:
        stmt = stmt.where(GalleryPhoto.author_user_id.not_in(blocked))
    if cursor:
        created, pid = _decode_cursor(cursor)
        stmt = stmt.where(
            or_(
                GalleryPhoto.created_at < created,
                and_(GalleryPhoto.created_at == created, GalleryPhoto.id < pid),
            )
        )
    rows = (await db.execute(stmt)).all()
    items = [photo_out(p, athlete, gym) for p, athlete, gym in rows[:limit]]
    next_cursor = _encode_cursor(rows[limit - 1][0]) if len(rows) > limit else None
    return PhotoPage(items=items, next_cursor=next_cursor)


def photo_out(photo: GalleryPhoto, athlete: AthleteProfile | None, gym: Gym) -> PhotoOut:
    if photo.kind == PhotoKind.OFFICIAL or athlete is None:
        author = PhotoAuthor(
            user_id=photo.author_user_id, name=gym.name, avatar_url=media_url(gym.logo)
        )
    else:
        author = PhotoAuthor(
            user_id=athlete.user_id, name=athlete.full_name, avatar_url=media_url(athlete.avatar)
        )
    return PhotoOut(
        id=photo.id,
        url=media_url(photo.media),
        width=photo.media.width,
        height=photo.media.height,
        caption=photo.caption,
        kind=photo.kind,
        gym_id=photo.gym_id,
        occurrence_id=photo.occurrence_id,
        author=author,
        created_at=photo.created_at,
    )


async def delete_photo(db: AsyncSession, photo_id: uuid.UUID, user: User) -> None:
    photo = await db.get(GalleryPhoto, photo_id)
    if photo is None or photo.status != ContentStatus.ACTIVE:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Foto não encontrada")
    if photo.author_user_id == user.id:
        photo.status = ContentStatus.REMOVED
        photo.media.status = ContentStatus.REMOVED
        await db.commit()
        await get_storage().delete(photo.media.storage_key)
        return
    gym = await db.get(Gym, photo.gym_id)
    if gym is not None and gym.owner_user_id == user.id:
        photo.status = ContentStatus.HIDDEN  # a academia oculta da própria vitrine
        await db.commit()
        return
    raise HTTPException(status.HTTP_403_FORBIDDEN, "Você não pode remover esta foto")
