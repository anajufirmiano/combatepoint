import uuid
from datetime import date
from decimal import Decimal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.models.enums import Sex
from app.schemas.catalog import ModalityBrief, RankOut
from app.schemas.common import LatLng


class AthleteModalityIn(BaseModel):
    modality_id: int
    rank_id: int | None = None
    # Graus/tarjas na faixa (0 a 4), só em modalidades e idades que usam
    degree: int | None = Field(default=None, ge=0, le=4)
    experience_months: int | None = Field(default=None, ge=0, le=900)

    @model_validator(mode="after")
    def rank_or_experience(self):
        if self.rank_id is None and self.experience_months is None:
            raise ValueError("informe a graduação ou o tempo de experiência")
        return self


def _past_birth_date(v: date) -> date:
    if v >= date.today():
        raise ValueError("Data de nascimento inválida")
    return v


class AthleteProfileIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    birth_date: date
    sex: Sex
    city: str | None = Field(default=None, max_length=120)
    neighborhood: str | None = Field(default=None, max_length=120)
    home_location: LatLng | None = None
    approx_weight_kg: Decimal | None = Field(default=None, ge=30, le=250, decimal_places=1)
    bio: str | None = Field(default=None, max_length=1000)
    avatar_id: uuid.UUID | None = None
    modalities: list[AthleteModalityIn] = Field(min_length=1)

    _birth = field_validator("birth_date")(classmethod(lambda cls, v: _past_birth_date(v)))


class AthleteModalityOut(BaseModel):
    modality: ModalityBrief
    rank: RankOut | None
    degree: int | None = None
    experience_months: int | None


class AthleteProfileOut(BaseModel):
    user_id: uuid.UUID
    full_name: str
    avatar_url: str | None = None
    # Só para o próprio atleta: reenviado no PUT para manter a foto ao editar o perfil.
    avatar_id: uuid.UUID | None = None
    # Data de nascimento só para o próprio atleta; idade para ele e para academias
    birth_date: date | None = None
    age: int | None = None
    sex: Sex | None = None
    city: str | None
    neighborhood: str | None
    home_location: LatLng | None
    approx_weight_kg: Decimal | None  # oculto (None) para outros atletas
    bio: str | None
    modalities: list[AthleteModalityOut]
