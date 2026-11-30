#!/bin/sh
set -e

echo "[VAANI] Applying database migrations..."
python manage.py migrate --noinput

if [ "$VAANI_SEED_DEMO" = "true" ]; then
  echo "[VAANI] Seeding demo data (idempotent — never deletes existing records)..."
  python manage.py seed_demo
fi

echo "[VAANI] Collecting static files..."
python manage.py collectstatic --noinput

echo "[VAANI] Starting gunicorn on :8000..."
exec gunicorn config.wsgi:application --bind 0.0.0.0:8000 --workers 2 --timeout 60
