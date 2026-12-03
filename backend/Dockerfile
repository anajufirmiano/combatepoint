FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PYTHONPATH=/app UV_PROJECT_ENVIRONMENT=/usr/local
COPY --from=ghcr.io/astral-sh/uv:0.5.11 /uv /bin/uv

WORKDIR /app
COPY pyproject.toml uv.lock ./
# Inclui o grupo "databricks" (pandas, pyarrow, databricks-sdk, psycopg) para que
# scripts/sync_databricks.py rode direto no container, sem --with.
RUN uv sync --frozen --no-dev --group databricks

COPY . .
EXPOSE 8000
CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port 8000"]
