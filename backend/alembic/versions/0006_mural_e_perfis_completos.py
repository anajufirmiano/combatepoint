"""professor, formato do open mat e faixa/nível do atleta

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-03 19:00:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = '0006'
down_revision: str | None = '0005'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column('gyms', sa.Column('head_instructor', sa.Text(), nullable=True))
    op.add_column(
        'gyms',
        sa.Column(
            'open_mat_tags',
            postgresql.ARRAY(sa.Text()),
            server_default=sa.text("'{}'::text[]"),
            nullable=False,
        ),
    )
    op.add_column('athlete_profiles', sa.Column('experience_level', sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column('athlete_profiles', 'experience_level')
    op.drop_column('gyms', 'open_mat_tags')
    op.drop_column('gyms', 'head_instructor')
