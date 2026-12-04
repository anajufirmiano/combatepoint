"""Limite de tentativas em memória (janela deslizante).

A API de produção roda em um único processo (por causa do agendador), então um
contador em memória basta para frear força bruta em login, código de senha,
denúncias e uploads. Se um dia houver mais réplicas, troque por Redis.
"""

import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request, status

from app.core.config import settings

_hits: dict[str, deque[float]] = defaultdict(deque)
_MAX_KEYS = 50_000


def client_ip(request: Request) -> str:
    # Com --proxy-headers o uvicorn já troca request.client pelo IP real vindo do Caddy
    return request.client.host if request.client else "unknown"


def hit(key: str, limit: int, window_s: int) -> None:
    """Registra uma tentativa e lança 429 se passar do limite na janela."""
    if not settings.rate_limit_enabled:
        return
    now = time.monotonic()
    if len(_hits) > _MAX_KEYS:
        _hits.clear()  # proteção simples de memória
    q = _hits[key]
    while q and q[0] <= now - window_s:
        q.popleft()
    if len(q) >= limit:
        retry = int(window_s - (now - q[0])) + 1
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Muitas tentativas. Aguarde um pouco e tente de novo.",
            headers={"Retry-After": str(retry)},
        )
    q.append(now)


def reset() -> None:
    """Usado nos testes."""
    _hits.clear()


def limit_by_ip(name: str, limit: int, window_s: int):
    """Dependência FastAPI: limita por IP do cliente."""

    async def dep(request: Request) -> None:
        hit(f"{name}:ip:{client_ip(request)}", limit, window_s)

    return dep
