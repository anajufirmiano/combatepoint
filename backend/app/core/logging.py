"""Logs da API sem dados pessoais sensíveis.

O log de acesso do uvicorn grava a URL completa, e várias rotas recebem a
posição GPS do atleta na query (?lat=..&lng=..) ou tokens (?token=..). Este
filtro troca esses valores por "***" antes de qualquer handler escrever a linha.
"""

import logging
import re

# Parâmetros de query que nunca vão para o log
_SENSITIVE_QUERY = re.compile(
    r"(?P<k>(?:^|[?&])(?:lat|lng|latitude|longitude|bbox|token|code|access_token|refresh_token)=)"
    r"[^&\s\"']*",
    re.IGNORECASE,
)
# Campos JSON que eventualmente aparecem em mensagens de erro
_SENSITIVE_JSON = re.compile(
    r"(?P<k>[\"'](?:password|new_password|refresh_token|access_token|code|lat|lng)[\"']\s*:\s*)"
    r"(?:\"[^\"]*\"|'[^']*'|[-\d.]+)",
    re.IGNORECASE,
)
_BEARER = re.compile(r"(Bearer\s+)[A-Za-z0-9._\-]+", re.IGNORECASE)


def redact(text: str) -> str:
    text = _SENSITIVE_QUERY.sub(r"\g<k>***", text)
    text = _SENSITIVE_JSON.sub(r'\g<k>"***"', text)
    return _BEARER.sub(r"\1***", text)


class RedactFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            record.msg = redact(record.msg)
        if record.args:
            if isinstance(record.args, tuple):
                record.args = tuple(redact(a) if isinstance(a, str) else a for a in record.args)
            elif isinstance(record.args, dict):
                record.args = {
                    k: redact(v) if isinstance(v, str) else v for k, v in record.args.items()
                }
        return True


_installed = False


def setup_logging() -> None:
    """Instala o filtro nos loggers da API e do uvicorn (idempotente)."""
    global _installed
    if _installed:
        return
    _installed = True
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    redactor = RedactFilter()
    for name in ("", "uvicorn", "uvicorn.access", "uvicorn.error", "combatspot", "fastapi"):
        logger = logging.getLogger(name)
        logger.addFilter(redactor)
        for handler in logger.handlers:
            handler.addFilter(redactor)
