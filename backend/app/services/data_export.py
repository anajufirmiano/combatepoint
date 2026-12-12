"""Cópia dos dados pessoais do titular (LGPD art. 18, II e V: acesso e portabilidade).

Devolve, em JSON, tudo o que o banco guarda ligado à conta, tabela por tabela.
Fica de fora só o que é segredo de segurança (hash da senha, tokens de sessão,
códigos de confirmação e o token de push do aparelho), que não serve ao titular e
abriria a conta para quem pegasse o arquivo.
"""

import enum
import uuid
from datetime import UTC, date, datetime
from decimal import Decimal
from typing import Any

from geoalchemy2.elements import WKBElement
from geoalchemy2.shape import to_shape
from sqlalchemy import inspect, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models import (
    AthleteModality,
    AthleteProfile,
    Attendance,
    ConsentRecord,
    ContentReport,
    Event,
    FavoriteGym,
    GalleryPhoto,
    Gym,
    MediaAsset,
    Notification,
    NotificationArea,
    PushDevice,
    User,
    UserBlock,
    UserMilestone,
)
from app.services.storage import media_url

# Segredos de segurança: não vão para a cópia
SKIP = {
    "password_hash",
    "expo_push_token",
    "checkin_code",
    "coverage",  # polígono calculado a partir de centro + raio, que já vão na cópia
}


def _value(v: Any) -> Any:
    if isinstance(v, uuid.UUID):
        return str(v)
    if isinstance(v, datetime | date):
        return v.isoformat()
    if isinstance(v, Decimal):
        return str(v)
    if isinstance(v, enum.Enum):
        return v.value
    if isinstance(v, WKBElement):
        shape = to_shape(v)
        if shape.geom_type == "Point":
            return {"lat": shape.y, "lng": shape.x}
        return None
    if isinstance(v, list | tuple):
        return [_value(x) for x in v]
    return v


def row(obj: Any) -> dict[str, Any]:
    mapper = inspect(obj).mapper
    return {
        attr.key: _value(getattr(obj, attr.key))
        for attr in mapper.column_attrs
        if attr.key not in SKIP
    }


async def _rows(db: AsyncSession, stmt) -> list[dict[str, Any]]:
    return [row(o) for o in (await db.scalars(stmt)).unique().all()]


async def export_user_data(db: AsyncSession, user: User) -> dict[str, Any]:
    uid = user.id
    owned_gyms = select(Gym.id).where(Gym.owner_user_id == uid)
    media = list(await db.scalars(select(MediaAsset).where(MediaAsset.owner_user_id == uid)))
    return {
        "sobre": (
            "Cópia dos seus dados pessoais no CombatePoint (LGPD art. 18). "
            "Ficam de fora só segredos de segurança: senha, sessões, códigos e token de push. "
            f"Dúvidas: {settings.privacy_contact_email}."
        ),
        "gerado_em": datetime.now(UTC).isoformat(),
        "conta": row(user),
        "aceites": await _rows(
            db,
            select(ConsentRecord)
            .where(ConsentRecord.user_id == uid)
            .order_by(ConsentRecord.accepted_at),
        ),
        "perfil_atleta": await _rows(
            db, select(AthleteProfile).where(AthleteProfile.user_id == uid)
        ),
        "modalidades": await _rows(
            db, select(AthleteModality).where(AthleteModality.athlete_id == uid)
        ),
        "academias": await _rows(db, select(Gym).where(Gym.owner_user_id == uid)),
        "treinos_divulgados": await _rows(db, select(Event).where(Event.gym_id.in_(owned_gyms))),
        "presencas": await _rows(
            db,
            select(Attendance).where(Attendance.athlete_id == uid).order_by(Attendance.created_at),
        ),
        "conquistas": await _rows(
            db,
            select(UserMilestone)
            .where(UserMilestone.user_id == uid)
            .order_by(UserMilestone.unlocked_at),
        ),
        "academias_favoritas": await _rows(
            db, select(FavoriteGym).where(FavoriteGym.athlete_id == uid)
        ),
        "arquivos_de_foto": [{**row(m), "url": media_url(m)} for m in media],
        "fotos_publicadas": await _rows(
            db, select(GalleryPhoto).where(GalleryPhoto.author_user_id == uid)
        ),
        "areas_de_aviso": await _rows(
            db, select(NotificationArea).where(NotificationArea.user_id == uid)
        ),
        "notificacoes": await _rows(
            db,
            select(Notification)
            .where(Notification.user_id == uid)
            .order_by(Notification.created_at),
        ),
        "aparelhos": await _rows(db, select(PushDevice).where(PushDevice.user_id == uid)),
        "bloqueios_feitos": await _rows(db, select(UserBlock).where(UserBlock.blocker_id == uid)),
        "denuncias_feitas": await _rows(
            db, select(ContentReport).where(ContentReport.reporter_id == uid)
        ),
    }
