"""Envio de e-mail transacional (códigos de confirmação de cadastro e de senha).

Ordem de preferência:
1. EMAIL_WEBHOOK_URL: POST JSON por HTTPS (porta 443), por exemplo um Google Apps
   Script. Serve para VPS em que a provedora bloqueia a porta SMTP.
2. SMTP_HOST: SMTP com STARTTLS.
3. Nenhum dos dois: fora de produção o e-mail vai para o log da API; em produção
   só registra o erro (sem o corpo, que tem o código).

Falha no envio nunca derruba a requisição: `send_email` devolve False e registra no log.
"""

import asyncio
import html
import logging
import smtplib
from email.message import EmailMessage

import httpx

from app.core.config import settings

log = logging.getLogger("combatspot.mail")

WEBHOOK_TIMEOUT_S = 15


def _send_smtp(msg: EmailMessage) -> None:
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as smtp:
        if settings.smtp_starttls:
            smtp.starttls()
        if settings.smtp_user:
            smtp.login(settings.smtp_user, settings.smtp_password or "")
        smtp.send_message(msg)


def mask_email(email: str) -> str:
    """ana.julia@x.com -> a***@x.com (o log não guarda o e-mail inteiro)."""
    user, _, domain = email.partition("@")
    return f"{user[:1]}***@{domain}" if domain else "***"


def text_to_html(text: str) -> str:
    """Versão HTML simples do texto (escapa e troca quebras de linha)."""
    paragraphs = [p for p in text.split("\n\n") if p.strip()]
    body = "".join(f"<p>{html.escape(p).replace(chr(10), '<br>')}</p>" for p in paragraphs)
    return (
        '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;'
        f'line-height:1.5;color:#071113">{body}</div>'
    )


def _webhook_client() -> httpx.AsyncClient:
    # Google Apps Script responde 302 para googleusercontent.com: seguir é obrigatório
    return httpx.AsyncClient(timeout=WEBHOOK_TIMEOUT_S, follow_redirects=True)


async def _send_webhook(to: str, subject: str, text: str, html_body: str) -> None:
    payload = {
        "secret": settings.email_webhook_secret,
        "to": to,
        "subject": subject,
        "text": text,
        "html": html_body,
    }
    async with _webhook_client() as client:
        resp = await client.post(settings.email_webhook_url, json=payload)
    resp.raise_for_status()
    # O Apps Script costuma responder 200 mesmo com erro; aceita {"ok": false} como falha
    try:
        data = resp.json()
    except ValueError:
        return
    if isinstance(data, dict) and data.get("ok") is False:
        raise RuntimeError(f"webhook recusou o envio: {str(data.get('error', ''))[:200]}")


async def send_email(to: str, subject: str, body: str, html_body: str | None = None) -> bool:
    """Envia o e-mail. Devolve False se não saiu; nunca lança exceção.

    Fora de produção e sem webhook/SMTP, o e-mail vai para o log e conta como enviado.
    """
    if settings.email_webhook_url:
        try:
            await _send_webhook(to, subject, body, html_body or text_to_html(body))
            return True
        except Exception:  # noqa: BLE001 — falha de e-mail não pode derrubar a requisição
            log.exception("Falha ao enviar e-mail pelo webhook para %s", mask_email(to))
            return False
    if not settings.smtp_host:
        if settings.is_production:
            # Nunca escrever o corpo (tem código) no log de produção
            log.error(
                "E-mail NÃO enviado: configure EMAIL_WEBHOOK_URL ou SMTP_HOST. Para: %s | %s",
                mask_email(to),
                subject,
            )
            return False
        log.warning(
            "E-mail não enviado (sem EMAIL_WEBHOOK_URL e SMTP_HOST). Para: %s | %s\n%s",
            to,
            subject,
            body,
        )
        # Em desenvolvimento/testes o log faz o papel da caixa de entrada
        return True
    msg = EmailMessage()
    msg["From"] = settings.mail_from
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body)
    msg.add_alternative(html_body or text_to_html(body), subtype="html")
    try:
        await asyncio.to_thread(_send_smtp, msg)
        return True
    except Exception:  # noqa: BLE001 — falha de e-mail não pode derrubar a requisição
        log.exception("Falha ao enviar e-mail por SMTP para %s", mask_email(to))
        return False
