import uuid

import jwt
from fastapi import APIRouter, HTTPException, Query, Request, status

from app.core.config import settings
from app.core.deps import DB, CurrentUser, GymUser
from app.core.rate_limit import hit
from app.models import MediaAsset
from app.models.enums import ContentStatus, PhotoKind
from app.schemas.media import (
    MediaOut,
    PhotoCreate,
    PhotoOut,
    PhotoPage,
    UploadComplete,
    UploadRequest,
    UploadTicket,
)
from app.services import events, gyms, media
from app.services.storage import get_storage, media_url
from app.services.storage.local import read_upload_token

router = APIRouter(tags=["media"])


@router.post("/uploads", response_model=UploadTicket, status_code=status.HTTP_201_CREATED)
async def request_upload(data: UploadRequest, user: CurrentUser, db: DB):
    """1º passo: pede uma URL para enviar a imagem direto ao storage."""
    hit(f"upload:user:{user.id}", 60, 3600)
    return await media.request_upload(db, user, data)


@router.put(
    "/uploads/{media_id}/content", status_code=status.HTTP_204_NO_CONTENT, include_in_schema=False
)
async def local_upload(media_id: uuid.UUID, request: Request, db: DB, token: str = Query()):
    """Destino do upload quando STORAGE_BACKEND=local (dev). Em produção o app envia ao S3/R2."""
    if settings.storage_backend != "local":
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    try:
        claims = read_upload_token(token)
    except jwt.PyJWTError:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Link de upload inválido") from None
    if claims["mid"] != str(media_id):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Link de upload inválido")
    asset = await db.get(MediaAsset, media_id)
    if asset is None or asset.status != ContentStatus.PENDING_UPLOAD:
        raise HTTPException(status.HTTP_409_CONFLICT, "Upload já concluído")
    body = await request.body()
    if len(body) > settings.max_upload_bytes:
        raise HTTPException(413, "Arquivo grande demais")
    ctype = request.headers.get("content-type", claims["ct"])
    await get_storage().write(claims["key"], body, ctype)


@router.post("/uploads/{media_id}/complete", response_model=MediaOut)
async def complete_upload(media_id: uuid.UUID, data: UploadComplete, user: CurrentUser, db: DB):
    """2º passo: confirma o envio; a imagem passa a poder ser usada."""
    asset = await media.get_own_asset(db, media_id, user)
    asset = await media.complete_upload(db, asset, data)
    return MediaOut(
        id=asset.id,
        purpose=asset.purpose,
        url=media_url(asset),
        width=asset.width,
        height=asset.height,
    )


@router.post(
    "/occurrences/{occurrence_id}/photos",
    response_model=list[PhotoOut],
    status_code=status.HTTP_201_CREATED,
)
async def post_occurrence_photos(
    occurrence_id: uuid.UUID, data: PhotoCreate, user: CurrentUser, db: DB
):
    occ = await events.get_occurrence(db, occurrence_id)
    photos = await media.post_occurrence_photos(db, occ, user, data)
    page = await media.list_photos(db, user, occurrence_id=occ.id, limit=100)
    ids = {p.id for p in photos}
    return [p for p in page.items if p.id in ids]


@router.get("/occurrences/{occurrence_id}/photos", response_model=PhotoPage)
async def occurrence_photos(
    occurrence_id: uuid.UUID,
    viewer: CurrentUser,
    db: DB,
    cursor: str | None = None,
    limit: int = Query(30, ge=1, le=100),
):
    occ = await events.get_occurrence(db, occurrence_id)
    return await media.list_photos(db, viewer, occurrence_id=occ.id, cursor=cursor, limit=limit)


@router.post(
    "/gyms/{gym_id}/photos", response_model=list[PhotoOut], status_code=status.HTTP_201_CREATED
)
async def post_gym_photos(gym_id: uuid.UUID, data: PhotoCreate, user: GymUser, db: DB):
    gym = await gyms.get_owned_gym(db, gym_id, user)
    photos = await media.post_gym_photos(db, gym, user, data)
    page = await media.list_photos(db, user, gym_id=gym.id, limit=100)
    ids = {p.id for p in photos}
    return [p for p in page.items if p.id in ids]


@router.get("/gyms/{gym_id}/photos", response_model=PhotoPage)
async def gym_photos(
    gym_id: uuid.UUID,
    viewer: CurrentUser,
    db: DB,
    kind: PhotoKind | None = None,
    cursor: str | None = None,
    limit: int = Query(30, ge=1, le=100),
):
    gym = await gyms.get_gym(db, gym_id)
    return await media.list_photos(db, viewer, gym_id=gym.id, kind=kind, cursor=cursor, limit=limit)


@router.delete("/photos/{photo_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_photo(photo_id: uuid.UUID, user: CurrentUser, db: DB):
    await media.delete_photo(db, photo_id, user)
