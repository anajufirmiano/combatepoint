"""Aviso de novos cadastros no Telegram do admin.

Opcional: só envia com TELEGRAM_BOT_TOKEN e TELEGRAM_ADMIN_CHAT_ID preenchidos.
Sem eles (testes, dev local) não faz nada. Uma falha do Telegram nunca
derruba o cadastro: o erro vai para o log e pronto.
"""

import html
import logging

import httpx

from app.core.config import settings
from app.models.enums import UserRole

log = logging.getLogger(__name__)

API_URL = "https://api.telegram.org/bot{token}/sendMessage"


def enabled() -> bool:
    return bool(settings.telegram_bot_token and settings.telegram_admin_chat_id)


def signup_text(role: UserRole, name: str | None, city: str | None, state: str | None) -> str:
    kind = "🥋 Novo atleta" if role == UserRole.ATHLETE else "🏟️ Nova academia"
    lines = [f"<b>{kind} no CombatePoint</b>", html.escape(name or "Sem nome")]
    place = " - ".join(p for p in (city, state) if p)
    if place:
        lines.append(f"📍 {html.escape(place)}")
    return "\n".join(lines)


async def _post(url: str, payload: dict) -> None:
    async with httpx.AsyncClient(timeout=settings.telegram_timeout_seconds) as client:
        r = await client.post(url, json=payload)
        r.raise_for_status()


async def send_admin_message(text: str) -> bool:
    if not enabled():
        return False
    url = API_URL.format(token=settings.telegram_bot_token)
    payload = {
        "chat_id": settings.telegram_admin_chat_id,
        "text": text,
        "parse_mode": "HTML",
        "disable_web_page_preview": True,
    }
    try:
        await _post(url, payload)
        return True
    except httpx.HTTPError as e:
        # Nunca loga a URL: ela contém o token do bot
        log.warning("Telegram: aviso de cadastro não enviado (%s)", type(e).__name__)
        return False


async def notify_signup(
    role: UserRole, name: str | None, city: str | None = None, state: str | None = None
) -> bool:
    if not enabled():
        return False
    return await send_admin_message(signup_text(role, name, city, state))
