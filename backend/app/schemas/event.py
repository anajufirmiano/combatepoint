import uuid
from datetime import date, datetime, time
from typing import Literal

from pydantic import BaseModel, Field, model_validator

from app.models.enums import (
    AccessMode,
    EventStatus,
    OccurrenceStatus,
    PriceType,
    SkillLevel,
    TrainingType,
)
from app.schemas.catalog import EquipmentOut, ModalityBrief
from app.schemas.common import LatLng
from app.schemas.gym import GymBrief, VisitorFeeOut

Weekday = Literal["MO", "TU", "WE", "TH", "FR", "SA", "SU"]


class Recurrence(BaseModel):
    """Repetição semanal: ex.: todo sábado = {by_weekday: ["SA"]}."""

    freq: Literal["weekly"] = "weekly"
    interval: int = Field(default=1, ge=1, le=4, description="1 = toda semana, 2 = quinzenal")
    by_weekday: list[Weekday] = Field(min_length=1)
    until: date | None = None


class EquipmentIn(BaseModel):
    equipment_id: int
    is_required: bool = True


class _EventFields(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=120)
    description: str | None = Field(default=None, max_length=4000)
    training_type: TrainingType | None = None
    level: SkillLevel | None = None
    access_mode: AccessMode | None = None
    price_type: PriceType | None = None
    price_cents: int | None = Field(default=None, gt=0)
    capacity: int | None = Field(default=None, gt=0, le=1000)
    safety_notes: str | None = Field(default=None, max_length=4000)
    modality_ids: list[int] | None = Field(default=None, min_length=1)
    equipment: list[EquipmentIn] | None = None
    location: LatLng | None = Field(default=None, description="Vazio = endereço da academia")
    address_override: str | None = None
    start_date: date | None = None
    start_time: time | None = None
    duration_minutes: int | None = Field(default=None, ge=15, le=720)
    timezone: str | None = None
    recurrence: Recurrence | None = None


class EventCreate(_EventFields):
    title: str = Field(min_length=3, max_length=120)
    training_type: TrainingType
    level: SkillLevel = SkillLevel.ALL_LEVELS
    access_mode: AccessMode = AccessMode.OPEN
    price_type: PriceType = PriceType.FREE
    modality_ids: list[int] = Field(min_length=1)
    equipment: list[EquipmentIn] = []
    start_date: date
    start_time: time
    duration_minutes: int = Field(ge=15, le=720)
    publish: bool = False

    @model_validator(mode="after")
    def check_price(self):
        if self.price_type == PriceType.DAY_USE and not self.price_cents:
            raise ValueError("day use exige price_cents")
        if self.price_type == PriceType.FREE and self.price_cents:
            raise ValueError("treino gratuito não deve ter price_cents")
        return self


class EventUpdate(_EventFields):
    """Campos omitidos não mudam. Para remover a recorrência envie clear_recurrence=true."""

    clear_recurrence: bool = False


class EventEquipmentOut(BaseModel):
    item: EquipmentOut
    is_required: bool


class OccurrenceBrief(BaseModel):
    id: uuid.UUID
    starts_at: datetime
    ends_at: datetime
    status: OccurrenceStatus
    confirmed_count: int


class EventOut(BaseModel):
    id: uuid.UUID
    gym: GymBrief
    title: str
    description: str | None
    training_type: TrainingType
    level: SkillLevel
    access_mode: AccessMode
    price_type: PriceType
    price_cents: int | None
    capacity: int | None
    safety_notes: str | None
    modalities: list[ModalityBrief]
    equipment: list[EventEquipmentOut]
    location: LatLng
    address_override: str | None
    timezone: str
    start_date: date
    start_time: time
    duration_minutes: int
    recurrence: Recurrence | None
    status: EventStatus
    published_at: datetime | None
    upcoming_occurrences: list[OccurrenceBrief] = []


class OccurrenceOut(BaseModel):
    """Item da agenda/mapa: uma data concreta com os dados do treino."""

    id: uuid.UUID
    event_id: uuid.UUID
    starts_at: datetime
    ends_at: datetime
    status: OccurrenceStatus
    is_exception: bool
    cancel_reason: str | None
    confirmed_count: int
    title: str
    training_type: TrainingType
    level: SkillLevel
    access_mode: AccessMode
    price_type: PriceType
    price_cents: int | None
    capacity: int | None
    is_recurring: bool
    modalities: list[ModalityBrief]
    gym: GymBrief
    location: LatLng
    timezone: str
    distance_m: float | None = None


class OccurrenceDetailOut(OccurrenceOut):
    description: str | None
    safety_notes: str | None
    house_rules: str | None
    address: str
    equipment: list[EventEquipmentOut]
    # Taxa de visitante da academia (None = não informada)
    visitor_fee: VisitorFeeOut | None = None


class MapPin(BaseModel):
    """Um pin por academia, com o próximo treino que passa nos filtros."""

    gym: GymBrief
    distance_m: float | None
    occurrences_count: int
    next_occurrence: OccurrenceOut


class OccurrenceCancel(BaseModel):
    reason: str | None = Field(default=None, max_length=500)


class OccurrenceReschedule(BaseModel):
    start_date: date
    start_time: time
    duration_minutes: int | None = Field(default=None, ge=15, le=720)


class FavoriteGymOut(BaseModel):
    gym: GymBrief
    favorited_at: datetime
    next_occurrence: OccurrenceOut | None = None


class GymAgendaItem(OccurrenceOut):
    """Data da agenda vista pela própria academia, com os pedidos aguardando decisão."""

    pending_count: int = 0
