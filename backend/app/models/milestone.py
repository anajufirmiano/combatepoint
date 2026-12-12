import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, UUIDPkMixin


class UserMilestone(UUIDPkMixin, Base):
    """Conquista de check-in desbloqueada (1, 5, 10, 25, 50, 100 open mats).

    A restrição única (user_id, milestone_code) garante que o mesmo marco não
    dispare duas vezes, mesmo com dois check-ins simultâneos.
    """

    __tablename__ = "user_milestones"
    __table_args__ = (UniqueConstraint("user_id", "milestone_code"),)

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    milestone_code: Mapped[str] = mapped_column(String(32), nullable=False)
    checkin_count: Mapped[int] = mapped_column(Integer, nullable=False)
    days_since_first_checkin: Mapped[int] = mapped_column(Integer, nullable=False)
    unlocked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
