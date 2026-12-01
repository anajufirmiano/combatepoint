"""Envio de push pela API do Expo (funciona para iOS e Android)."""

import logging
from dataclasses import dataclass
from typing import Protocol

import httpx

from app.core.config import settings

log = logging.getLogger("combatspot.push")
CHUNK = 100


@dataclass
class PushMessage:
    token: str
    title: str
    body: str | None
    data: dict | None


@dataclass
class PushResult:
    token: str
    ok: bool
    device_not_registered: bool = False


class PushSender(Protocol):
    async def send(self, messages: list[PushMessage]) -> list[PushResult]: ...


class ExpoPushSender:
    async def send(self, messages: list[PushMessage]) -> list[PushResult]:
        headers = {"Accept": "application/json", "Content-Type": "application/json"}
        if settings.expo_access_token:
            headers["Authorization"] = f"Bearer {settings.expo_access_token}"
        results: list[PushResult] = []
        async with httpx.AsyncClient(timeout=15) as client:
            for i in range(0, len(messages), CHUNK):
                chunk = messages[i : i + CHUNK]
                payload = [
                    {
                        "to": m.token,
                        "title": m.title,
                        "body": m.body,
                        "data": m.data or {},
                        "sound": "default",
                    }
                    for m in chunk
                ]
                resp = await client.post(settings.expo_push_url, json=payload, headers=headers)
                resp.raise_for_status()
                for msg, ticket in zip(chunk, resp.json().get("data", []), strict=False):
                    error = (ticket.get("details") or {}).get("error")
                    results.append(
                        PushResult(
                            token=msg.token,
                            ok=ticket.get("status") == "ok",
                            device_not_registered=error == "DeviceNotRegistered",
                        )
                    )
        return results


_sender: PushSender = ExpoPushSender()


def get_push_sender() -> PushSender:
    return _sender


def set_push_sender(sender: PushSender) -> None:
    """Permite trocar o envio real por um falso nos testes."""
    global _sender
    _sender = sender
