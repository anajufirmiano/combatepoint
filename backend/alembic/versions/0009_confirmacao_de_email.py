"""confirmação de e-mail no cadastro (código de 6 dígitos)

Revision ID: 0009
Revises: 0008
Create Date: 2026-12-04 03:00:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0009'
down_revision: str | None = '0008'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        'users',
        sa.Column('email_verified', sa.Boolean(), server_default='false', nullable=False),
    )
    # Contas criadas antes desta migração continuam entrando normalmente: elas já
    # usavam o app sem a confirmação, então ficam marcadas como verificadas.
    op.execute('UPDATE users SET email_verified = true')
    op.create_table(
        'email_verification_codes',
        sa.Column('user_id', sa.Uuid(), nullable=False),
        sa.Column('code_hash', sa.String(length=64), nullable=False),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('used_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('attempts', sa.Integer(), server_default='0', nullable=False),
        sa.Column('id', sa.Uuid(), server_default=sa.text('gen_random_uuid()'), nullable=False),
        sa.Column(
            'created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ['user_id'],
            ['users.id'],
            name=op.f('fk_email_verification_codes_user_id_users'),
            ondelete='CASCADE',
        ),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_email_verification_codes')),
    )
    op.create_index(
        op.f('ix_email_verification_codes_user_id'),
        'email_verification_codes',
        ['user_id'],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        op.f('ix_email_verification_codes_user_id'), table_name='email_verification_codes'
    )
    op.drop_table('email_verification_codes')
    op.drop_column('users', 'email_verified')
