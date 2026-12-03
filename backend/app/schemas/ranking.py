import uuid
from typing import Literal

from pydantic import BaseModel

RankingPeriod = Literal["month", "all"]


class AthleteRankingEntry(BaseModel):
    position: int
    athlete_id: uuid.UUID
    name: str
    avatar_url: str | None = None
    home_gym_name: str | None = None
    trainings: int
    distinct_gyms: int
    points: int


class GymRankingEntry(BaseModel):
    position: int
    gym_id: uuid.UUID
    name: str
    neighborhood: str | None
    city: str
    logo_url: str | None = None
    open_mats_held: int
    checkins_received: int
    points: int


class AthleteRankingOut(BaseModel):
    period: RankingPeriod
    # Mês do ranking mensal ("2026-11"); vazio no geral
    month: str | None = None
    entries: list[AthleteRankingEntry]
    # Posição de quem está vendo (mesmo fora do top), quando for atleta pontuado
    me: AthleteRankingEntry | None = None


class GymRankingOut(BaseModel):
    period: RankingPeriod
    month: str | None = None
    entries: list[GymRankingEntry]
    me: GymRankingEntry | None = None
