"""Envio de e-mail transacional. Sem SMTP configurado, o e-mail vai para o log da API."""

import asyncio
import logging
import smtplib
from email.message import EmailMessage

from app.core.config import settings

log = logging.getLogger("combatspot.mail")


def _send_smtp(msg: EmailMessage) -> None:
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as smtp:
        if settings.smtp_starttls:
            smtp.starttls()
        if settings.smtp_user:
            smtp.login(settings.smtp_user, settings.smtp_password or "")
        smtp.send_message(msg)


async def send_email(to: str, subject: str, body: str) -> None:
    if not settings.smtp_host:
        log.warning("E-mail não enviado (SMTP_HOST vazio). Para: %s | %s\n%s", to, subject, body)
        return
    msg = EmailMessage()
    msg["From"] = settings.mail_from
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body)
    try:
        await asyncio.to_thread(_send_smtp, msg)
    except Exception:  # noqa: BLE001 — falha de e-mail não pode derrubar a requisição
        log.exception("Falha ao enviar e-mail para %s", to)
