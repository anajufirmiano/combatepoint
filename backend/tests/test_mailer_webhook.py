import json

import httpx
import pytest

from app.core.config import settings
from app.services import auth as auth_service
from app.services import mailer
from tests.test_email_verification import REGISTER, RESEND, VERIFY, athlete_body

HOOK = "https://script.google.com/macros/s/abc/exec"


class FakeWebhook:
    """Imita o Google Apps Script: 302 para googleusercontent e depois 200."""

    def __init__(self, status: int = 200, reply: dict | None = None):
        self.status = status
        self.reply = reply if reply is not None else {"ok": True}
        self.payloads: list[dict] = []

    def handler(self, request: httpx.Request) -> httpx.Response:
        if request.url.host == "script.google.com":
            self.payloads.append(json.loads(request.content))
            return httpx.Response(
                302, headers={"Location": "https://script.googleusercontent.com/echo?x=1"}
            )
        return httpx.Response(self.status, json=self.reply)


@pytest.fixture
def webhook(monkeypatch):
    fake = FakeWebhook()
    monkeypatch.setattr(settings, "email_webhook_url", HOOK)
    monkeypatch.setattr(settings, "email_webhook_secret", "segredo-do-script")
    monkeypatch.setattr(settings, "smtp_host", "smtp.nao-deve-ser-usado.com")
    monkeypatch.setattr(
        mailer,
        "_webhook_client",
        lambda: httpx.AsyncClient(
            transport=httpx.MockTransport(fake.handler), follow_redirects=True
        ),
    )
    return fake


async def test_webhook_sends_json_and_follows_redirect(webhook):
    assert await mailer.send_email("ana@example.com", "Assunto", "Olá!\n\nLinha 1\nLinha 2")
    assert webhook.payloads == [
        {
            "secret": "segredo-do-script",
            "to": "ana@example.com",
            "subject": "Assunto",
            "text": "Olá!\n\nLinha 1\nLinha 2",
            "html": mailer.text_to_html("Olá!\n\nLinha 1\nLinha 2"),
        }
    ]
    assert "<p>Linha 1<br>Linha 2</p>" in webhook.payloads[0]["html"]


def test_real_client_follows_redirects():
    client = mailer._webhook_client()
    assert client.follow_redirects is True


async def test_webhook_failures_return_false(webhook):
    webhook.status = 500
    assert await mailer.send_email("ana@example.com", "A", "B") is False
    webhook.status, webhook.reply = 200, {"ok": False, "error": "quota"}
    assert await mailer.send_email("ana@example.com", "A", "B") is False


async def test_register_sends_code_by_webhook(client, webhook):
    r = await client.post(REGISTER, json=athlete_body("hook@example.com"))
    assert r.status_code == 201, r.text
    code = r.json()["debug_code"]
    sent = webhook.payloads[0]
    assert sent["to"] == "hook@example.com"
    assert code in sent["text"] and code in sent["html"]
    r = await client.post(VERIFY, json={"email": "hook@example.com", "code": code})
    assert r.status_code == 200


async def test_register_survives_email_failure_and_resend_works_right_away(client, webhook):
    webhook.status = 500
    r = await client.post(REGISTER, json=athlete_body("falha@example.com"))
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["resend_in_seconds"] == 0
    assert body["debug_code"] is None
    assert "conta foi criada" in body["detail"]

    # ainda fora do ar: 503 claro (sem esperar 1 minuto)
    r = await client.post(RESEND, json={"email": "falha@example.com"})
    assert r.status_code == 503
    # voltou: o reenvio sai na hora e o código confirma a conta
    webhook.status = 200
    r = await client.post(RESEND, json={"email": "falha@example.com"})
    assert r.status_code == 202, r.text
    r = await client.post(
        VERIFY, json={"email": "falha@example.com", "code": r.json()["debug_code"]}
    )
    assert r.status_code == 200


async def test_register_survives_unexpected_error_while_sending(client, monkeypatch):
    async def boom(*args, **kwargs):
        raise OSError(101, "Network is unreachable")

    monkeypatch.setattr(auth_service, "send_email", boom)
    r = await client.post(REGISTER, json=athlete_body("boom@example.com"))
    assert r.status_code == 201, r.text
    assert r.json()["resend_in_seconds"] == 0


async def test_forgot_password_by_webhook(client, webhook):
    await client.post(REGISTER, json=athlete_body("senha@example.com"))
    r = await client.post("/api/v1/auth/password/forgot", json={"email": "senha@example.com"})
    assert r.status_code == 202
    assert webhook.payloads[-1]["subject"].startswith("Seu código para redefinir a senha")
    assert r.json()["debug_code"] in webhook.payloads[-1]["html"]
