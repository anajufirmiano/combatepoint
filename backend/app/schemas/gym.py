import re
import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.models.enums import OpenMatTag
from app.schemas.catalog import ModalityBrief
from app.schemas.common import LatLng

_INSTAGRAM = re.compile(r"^[A-Za-z0-9._]{1,30}$")


def normalize_open_mat_tags(value: list[OpenMatTag] | None) -> list[OpenMatTag] | None:
    """Tira repetidas, mantém a ordem e não deixa marcar Gratuito com Taxa de visitante."""
    if value is None:
        return None
    tags = list(dict.fromkeys(value))
    if OpenMatTag.FREE in tags and OpenMatTag.VISITOR_FEE in tags:
        raise ValueError("Escolha Gratuito ou Taxa de visitante, não os dois")
    return tags


def _blank(value: str | None) -> str | None:
    if value is None:
        return None
    value = " ".join(value.split())
    return value or None


def normalize_instagram(value: str | None) -> str | None:
    """Aceita "@academia", "academia" ou o link do perfil; guarda só o usuário."""
    if value is None:
        return None
    v = value.strip()
    v = re.sub(r"^(https?://)?(www\.)?instagram\.com/", "", v, flags=re.IGNORECASE)
    v = v.split("?")[0].strip("/").lstrip("@")
    if not v:
        return None
    if not _INSTAGRAM.match(v):
        raise ValueError("Instagram inválido: use o @ da academia (letras, números, . e _)")
    return v


class GymBase(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=2000)
    street: str | None = None
    number: str | None = None
    complement: str | None = None
    neighborhood: str | None = None
    city: str = Field(min_length=2)
    state: str = Field(min_length=2, max_length=2, description="UF, ex.: RJ")
    postal_code: str | None = None
    location: LatLng
    phone: str | None = None
    whatsapp: str | None = None
    email: EmailStr | None = None
    instagram: str | None = None
    website: str | None = None
    house_rules: str | None = Field(default=None, max_length=4000)
    head_instructor: str | None = Field(default=None, max_length=120)
    open_mat_tags: list[OpenMatTag] = Field(default_factory=list, max_length=4)

    _instagram = field_validator("instagram")(classmethod(lambda cls, v: normalize_instagram(v)))
    _tags = field_validator("open_mat_tags")(classmethod(lambda cls, v: normalize_open_mat_tags(v)))
    _instructor = field_validator("head_instructor")(classmethod(lambda cls, v: _blank(v)))


class GymCreate(GymBase):
    modality_ids: list[int] = Field(min_length=1)


class GymUpdate(BaseModel):
    logo_id: uuid.UUID | None = None
    cover_id: uuid.UUID | None = None
    name: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = None
    street: str | None = None
    number: str | None = None
    complement: str | None = None
    neighborhood: str | None = None
    city: str | None = None
    state: str | None = Field(default=None, min_length=2, max_length=2)
    postal_code: str | None = None
    location: LatLng | None = None
    phone: str | None = None
    whatsapp: str | None = None
    email: EmailStr | None = None
    instagram: str | None = None
    website: str | None = None
    house_rules: str | None = None
    head_instructor: str | None = Field(default=None, max_length=120)
    open_mat_tags: list[OpenMatTag] | None = Field(default=None, max_length=4)
    modality_ids: list[int] | None = Field(default=None, min_length=1)

    _instagram = field_validator("instagram")(classmethod(lambda cls, v: normalize_instagram(v)))
    _tags = field_validator("open_mat_tags")(classmethod(lambda cls, v: normalize_open_mat_tags(v)))
    _instructor = field_validator("head_instructor")(classmethod(lambda cls, v: _blank(v)))


class GymOut(GymBase):
    id: uuid.UUID
    slug: str
    owner_user_id: uuid.UUID
    is_verified: bool
    logo_url: str | None = None
    cover_url: str | None = None
    modalities: list[ModalityBrief]


class GymBrief(BaseModel):
    id: uuid.UUID
    name: str
    slug: str
    neighborhood: str | None
    city: str
    location: LatLng
    logo_url: str | None = None
    cover_url: str | None = None
    is_verified: bool = False


class GymNearbyOut(GymBrief):
    distance_m: float
    modalities: list[ModalityBrief]


class GymLookupOut(BaseModel):
    """Busca pública (cadastro do atleta): só o necessário para escolher a academia."""

    id: uuid.UUID
    name: str
    neighborhood: str | None
    city: str
    state: str


class GymDirectoryItem(GymBrief):
    state: str
    instagram: str | None
    open_mat_tags: list[OpenMatTag] = []
    modalities: list[ModalityBrief]
    distance_m: float | None = None
    open_mat_today: bool = False
    next_occurrence_at: datetime | None = None
