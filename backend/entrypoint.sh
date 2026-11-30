#!/bin/sh
set -e

echo "[entrypoint] Running database migrations (waiting for PostgreSQL if needed)..."
tries=0
until alembic upgrade head; do
  tries=$((tries + 1))
  if [ "$tries" -ge 20 ]; then
    echo "[entrypoint] Migrations failed after $tries attempts - giving up" >&2
    exit 1
  fi
  echo "[entrypoint] Database not ready yet (attempt $tries) - retrying in 3s"
  sleep 3
done

echo "[entrypoint] Seeding default categories / optional demo data..."
python -m app.seed

echo "[entrypoint] Starting API server"
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}"
