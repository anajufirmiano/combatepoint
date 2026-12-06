"""Prazos de guarda dos dados (LGPD art. 15 e 16): apaga o que já cumpriu a finalidade.

Roda uma vez por dia no agendador (ENABLE_SCHEDULER=true). Os mesmos prazos estão
na Política de Privacidade (/legal/privacidade) e em docs/lgpd/retencao.md: se
mudar um número aqui, mude lá também.

O que não está aqui:
- dados da conta ativa (perfil, presenças, fotos, academias): ficam enquanto a
  conta existir e saem na hora em que a pessoa exclui a conta;
- registros de acesso (IP, data e hora): o Marco Civil (art. 15) obriga a guardar
  por 6 meses; ficam no log do servidor, não no banco (ver docs/lgpd/retencao.md).
"""

import logging
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    ContentReport,
    EmailVerificationCode,
    Notification,
    PasswordResetCode,
    PushDevice,
    RefreshToken,
    User,
)

log = logging.getLogger("combatspot.retention")

# Prazos (em dias)
EXPIRED_CODES_DAYS = 1  # códigos de 6 dígitos, depois de vencidos
EXPIRED_SESSIONS_DAYS = 1  # sessões (refresh tokens), depois de vencidas
UNVERIFIED_ACCOUNT_DAYS = 30  # cadastro que nunca confirmou o e-mail
NOTIFICATION_DAYS = 180  # avisos da caixa de entrada
IDLE_PUSH_DEVICE_DAYS = 180  # aparelho que não abre o app há esse tempo
REPORT_DAYS = 365  # denúncias, depois de analisadas ou não


async def purge_expired(db: AsyncSession, now: datetime | None = None) -> dict[str, int]:
    now = now or datetime.now(UTC)

    def days(n: int) -> datetime:
        return now - timedelta(days=n)

    steps = {
        "codigos_senha": delete(PasswordResetCode).where(
            PasswordResetCode.expires_at < days(EXPIRED_CODES_DAYS)
        ),
        "codigos_email": delete(EmailVerificationCode).where(
            EmailVerificationCode.expires_at < days(EXPIRED_CODES_DAYS)
        ),
        "sessoes": delete(RefreshToken).where(
            RefreshToken.expires_at < days(EXPIRED_SESSIONS_DAYS)
        ),
        "contas_nao_confirmadas": delete(User).where(
            User.email_verified.is_(False), User.created_at < days(UNVERIFIED_ACCOUNT_DAYS)
        ),
        "notificacoes": delete(Notification).where(
            Notification.created_at < days(NOTIFICATION_DAYS)
        ),
        "aparelhos": delete(PushDevice).where(
            func.coalesce(PushDevice.last_seen_at, PushDevice.created_at)
            < days(IDLE_PUSH_DEVICE_DAYS)
        ),
        "denuncias": delete(ContentReport).where(ContentReport.created_at < days(REPORT_DAYS)),
    }
    counts: dict[str, int] = {}
    for name, stmt in steps.items():
        result = await db.execute(stmt.execution_options(synchronize_session=False))
        counts[name] = result.rowcount or 0
    await db.commit()
    log.info("retenção: %s", counts)
    return counts
