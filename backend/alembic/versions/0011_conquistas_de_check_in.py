"""Conquistas de check-in (marcos de open mats)

- user_milestones: um marco por usuário (1, 5, 10, 25, 50, 100 check-ins
  validados em treinos do tipo open mat; outros tipos não contam), com restrição única (user_id, milestone_code) para o mesmo marco
  nunca disparar duas vezes.
- Quem já tinha check-ins recebe os marcos já alcançados, com a data do check-in
  que bateu cada um. Assim o primeiro check-in depois do deploy não mostra uma
  conquista antiga como se fosse nova.

Revision ID: 0011
Revises: 0010
Create Date: 2026-12-12 12:00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0011"
down_revision: str | None = "0010"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Mesma lista de app/services/milestones.py (congelada aqui: migração não importa o app)
THRESHOLDS = (1, 5, 10, 25, 50, 100)
TZ = "America/Sao_Paulo"


def upgrade() -> None:
    op.create_table(
        "user_milestones",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("milestone_code", sa.String(length=32), nullable=False),
        sa.Column("checkin_count", sa.Integer(), nullable=False),
        sa.Column("days_since_first_checkin", sa.Integer(), nullable=False),
        sa.Column("unlocked_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("id", sa.Uuid(), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_user_milestones_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_user_milestones")),
        sa.UniqueConstraint(
            "user_id", "milestone_code", name=op.f("uq_user_milestones_user_id")
        ),
    )
    op.create_index(
        op.f("ix_user_milestones_user_id"), "user_milestones", ["user_id"], unique=False
    )
    thresholds = ", ".join(str(n) for n in THRESHOLDS)
    op.execute(
        f"""
        WITH ranked AS (
            SELECT
                a.athlete_id,
                a.checked_in_at,
                row_number() OVER (
                    PARTITION BY a.athlete_id ORDER BY a.checked_in_at, a.id
                ) AS n,
                min(a.checked_in_at) OVER (PARTITION BY a.athlete_id) AS first_at
            FROM attendances a
            JOIN event_occurrences o ON o.id = a.occurrence_id
            JOIN events e ON e.id = o.event_id
            WHERE a.checked_in_at IS NOT NULL AND e.training_type = 'open_mat'
        )
        INSERT INTO user_milestones
            (user_id, milestone_code, checkin_count, days_since_first_checkin, unlocked_at)
        SELECT
            athlete_id,
            'open_mats_' || n,
            n,
            GREATEST(
                1,
                (checked_in_at AT TIME ZONE '{TZ}')::date - (first_at AT TIME ZONE '{TZ}')::date
            ),
            checked_in_at
        FROM ranked
        WHERE n IN ({thresholds})
        """
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_user_milestones_user_id"), table_name="user_milestones")
    op.drop_table("user_milestones")
