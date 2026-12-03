import re
import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

from app.models.enums import FeePayment, VisitorFee
from app.schemas.catalog import ModalityBrief
from app.schemas.common import LatLng

_INSTAGRAM = re.compile(r"^[A-Za-z0-9._]{1,30}$")


def clear_fee_details(obj) -> None:
    """Gratuito (ou não informado) não tem valor, forma de pagamento nem chave Pix."""
    if obj.visitor_fee != VisitorFee.PAID:
        obj.visitor_fee_cents = None
        obj.visitor_fee_payment = None
        obj.pix_key = None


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
    # Taxa de visitante: só informação; o pagamento é direto com a academia
    visitor_fee: VisitorFee | None = None
    visitor_fee_cents: int | None = Field(default=None, ge=0, le=100_000)
    visitor_fee_payment: FeePayment | None = None
    pix_key: str | None = Field(default=None, max_length=140)

    _instagram = field_validator("instagram")(classmethod(lambda cls, v: normalize_instagram(v)))
    _texts = field_validator("head_instructor", "pix_key")(classmethod(lambda cls, v: _blank(v)))

    @model_validator(mode="after")
    def _fee(self):
        clear_fee_details(self)
        return self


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
    visitor_fee: VisitorFee | None = None
    visitor_fee_cents: int | None = Field(default=None, ge=0, le=100_000)
    visitor_fee_payment: FeePayment | None = None
    pix_key: str | None = Field(default=None, max_length=140)
    modality_ids: list[int] | None = Field(default=None, min_length=1)

    _instagram = field_validator("instagram")(classmethod(lambda cls, v: normalize_instagram(v)))
    _texts = field_validator("head_instructor", "pix_key")(classmethod(lambda cls, v: _blank(v)))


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
    visitor_fee: VisitorFee | None = None
    modalities: list[ModalityBrief]
    distance_m: float | None = None
    open_mat_today: bool = False
    next_occurrence_at: datetime | None = None


class VisitorFeeOut(BaseModel):
    """Taxa de visitante mostrada no treino (vem do cadastro da academia)."""

    visitor_fee: VisitorFee
    visitor_fee_cents: int | None = None
    visitor_fee_payment: FeePayment | None = None
    pix_key: str | None = None
