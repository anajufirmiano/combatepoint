"""academias, ranking e cadastro por perfil

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-03 15:40:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0004'
down_revision: str | None = '0003'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Busca de academias sem acento ("Itaborai" acha "Itaboraí")
    op.execute("CREATE EXTENSION IF NOT EXISTS unaccent")
    op.add_column('users', sa.Column('home_gym_id', sa.Uuid(), nullable=True))
    op.add_column('users', sa.Column('home_gym_name', sa.Text(), nullable=True))
    op.create_index(op.f('ix_users_home_gym_id'), 'users', ['home_gym_id'], unique=False)
    op.create_foreign_key(
        op.f('fk_users_home_gym_id_gyms'), 'users', 'gyms', ['home_gym_id'], ['id'],
        ondelete='SET NULL',
    )
    # Ranking: check-ins por data
    op.create_index(
        'ix_attendances_checked_in_at', 'attendances', ['checked_in_at'],
        postgresql_where=sa.text('checked_in_at IS NOT NULL'),
    )


def downgrade() -> None:
    op.drop_index('ix_attendances_checked_in_at', table_name='attendances')
    op.drop_constraint(op.f('fk_users_home_gym_id_gyms'), 'users', type_='foreignkey')
    op.drop_index(op.f('ix_users_home_gym_id'), table_name='users')
    op.drop_column('users', 'home_gym_name')
    op.drop_column('users', 'home_gym_id')
