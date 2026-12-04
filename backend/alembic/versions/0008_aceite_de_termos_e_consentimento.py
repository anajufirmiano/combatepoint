"""aceite dos termos/política e consentimento do responsável (LGPD)

Revision ID: 0008
Revises: 0007
Create Date: 2026-12-04 12:00:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0008'
down_revision: str | None = '0007'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Contas antigas ficam com NULL: o app pede o aceite na próxima vez que entrarem.
    op.add_column('users', sa.Column('terms_version', sa.Text(), nullable=True))
    op.add_column('users', sa.Column('terms_accepted_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column(
        'users', sa.Column('guardian_consent_at', sa.DateTime(timezone=True), nullable=True)
    )


def downgrade() -> None:
    op.drop_column('users', 'guardian_consent_at')
    op.drop_column('users', 'terms_accepted_at')
    op.drop_column('users', 'terms_version')
