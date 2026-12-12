import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field, model_validator

from app.models.enums import AttendanceStatus, CheckinMethod, Sex
from app.schemas.athlete import AthleteModalityOut
from app.schemas.common import LatLng
from app.schemas.event import OccurrenceOut
from app.schemas.milestone import UnlockedMilestoneOut


class AttendanceIn(BaseModel):
    message: str | None = Field(default=None, max_length=500)
    equipment_ack: bool = False


class AttendanceOut(BaseModel):
    id: uuid.UUID
    occurrence_id: uuid.UUID
    status: AttendanceStatus
    equipment_ack: bool
    rejection_reason: str | None
    checked_in_at: datetime | None
    checkin_method: CheckinMethod | None
    created_at: datetime
    # Só no check-in do atleta, quando ele bate um novo marco (1, 5, 10, 25, 50, 100)
    unlocked_milestone: UnlockedMilestoneOut | None = None


class MyAttendanceOut(AttendanceOut):
    occurrence: OccurrenceOut


class AttendeeOut(BaseModel):
    attendance_id: uuid.UUID
    athlete_id: uuid.UUID
    full_name: str
    avatar_url: str | None
    sex: Sex | None = None
    age: int | None = None  # só para a academia dona do treino
    modalities: list[AthleteModalityOut]
    status: AttendanceStatus
    checked_in: bool
    # Só para a academia dona do treino:
    approx_weight_kg: Decimal | None = None
    message: str | None = None
    equipment_ack: bool | None = None
    requested_at: datetime | None = None


class DecisionIn(BaseModel):
    reason: str | None = Field(default=None, max_length=500)


class CheckInIn(BaseModel):
    method: Literal["gps", "qr_code"]
    location: LatLng | None = None
    code: str | None = None

    @model_validator(mode="after")
    def check_payload(self):
        if self.method == "gps" and self.location is None:
            raise ValueError("check-in por GPS exige location")
        if self.method == "qr_code" and not self.code:
            raise ValueError("check-in por QR exige code")
        return self


class CheckinCodeOut(BaseModel):
    occurrence_id: uuid.UUID
    code: str
    qr_payload: str
