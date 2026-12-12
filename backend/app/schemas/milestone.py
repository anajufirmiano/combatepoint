from datetime import datetime

from pydantic import BaseModel


class UnlockedMilestoneOut(BaseModel):
    """Conquista de check-in, pronta para o card de parabéns no app."""

    code: str
    title: str
    message: str
    checkin_count: int
    days_since_first_checkin: int
    unlocked_at: datetime
