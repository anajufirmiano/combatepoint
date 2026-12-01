import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from app.models.enums import ReportTargetType


class ReportIn(BaseModel):
    target_type: ReportTargetType
    target_id: uuid.UUID
    reason: str = Field(min_length=3, max_length=1000)


class ReportOut(BaseModel):
    id: uuid.UUID
    status: str
    created_at: datetime


class BlockIn(BaseModel):
    user_id: uuid.UUID


class BlockOut(BaseModel):
    user_id: uuid.UUID
    name: str | None = None  # nome do atleta ou da academia, para a lista de bloqueados
    created_at: datetime


class DeleteAccountIn(BaseModel):
    password: str
