FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# sqlite3 is bundled with Python; no extra system deps needed.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Bundled Noto Sans Tamil fonts ship with the app (backend/fonts/).
# Persistent DB location lives in the mounted volume (/data).
ENV VAANI_DB_PATH=/data/db.sqlite3
RUN mkdir -p /data

COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

EXPOSE 8000

ENTRYPOINT ["/entrypoint.sh"]
