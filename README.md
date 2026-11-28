# VAANI AI

**Voice-First Community Healthcare Data Collection and Reporting for India.**

VAANI AI ("vaani" = வாணி, "voice") is a Tamil-first, voice-driven health survey
and reporting assistant for ASHA workers, ANMs and rural frontline healthcare
workers. Workers speak a household survey in Tamil or English; VAANI converts
the speech to text, extracts structured health indicators, and produces
database-backed dashboard analytics and downloadable PDF reports.

> **Demo environment.** This project ships with anonymous demonstration data
> only (household reference IDs — never real names, phone numbers or Aadhaar).
> A "DEMO DATA" badge is shown in the app.

---

## Problem statement

Frontline workers (ASHA/ANM) collect community health data on paper or by
memory, then transcribe it later. This is slow, error-prone, and produces
delayed, incomplete reports. There is no Tamil-first, voice-driven tool that
turns a spoken field visit directly into structured, reportable data.

VAANI AI closes that loop: **speak → structured data → saved record → live
dashboard → PDF report**, with minimal typing.

## Target users

- ASHA workers (Accredited Social Health Activists)
- ANMs (Auxiliary Nurse Midwives)
- Rural/community frontline healthcare workers in Tamil Nadu and India

## Main features

- **Voice survey capture** — browser Web Speech API (Tamil/English/Hindi) with a
  clearly-labelled demo fallback when speech recognition is unavailable.
- **Structured extraction** — parses households, population, pregnant women,
  children <5, immunization follow-ups, hypertension/diabetes screenings and
  referrals, including Tamil numerals and number words.
- **Confirm-before-save** — every record requires explicit worker confirmation.
- **Dashboard analytics** — weekly trend, village-wise visits, follow-up
  completion, maternal/child activity.
- **Household & follow-up tracking** — anonymous household references with
  longitudinal follow-up management (pending/due/overdue/completed/referred).
- **PDF reports** — daily/weekly/monthly ReportLab reports with Tamil text
  support (Noto Sans Tamil), completeness indicators and category breakdowns.
- **Voice follow-ups** — "HH 125 immunization follow-up completed" updates the
  follow-up registry via voice.

## Architecture

```
┌───────────────────────────────────────────────────────────────┐
│                          Browser                              │
│  React + TypeScript (Vite)  ·  Web Speech API  ·  teal/navy   │
└──────────────────────────────┬────────────────────────────────┘
                               │  /api/*
                               ▼
┌───────────────────────────────────────────────────────────────┐
│                       Nginx (frontend)                        │
│    serves static React build · proxies /api/ → backend:8000   │
└──────────────────────────────┬────────────────────────────────┘
                               │
                               ▼
┌───────────────────────────────────────────────────────────────┐
│                Django REST Framework (Gunicorn)               │
│   surveys · households · reports apps  ·  ReportLab PDF       │
└──────────────────────────────┬────────────────────────────────┘
                               │
                               ▼
                    SQLite (persistent volume)
```

```
backend/
  config/        Django project (settings, urls)
  surveys/       Village, ASHAWorker, SurveyEntry + dashboard API
  households/    Household, FollowUp + dashboard/complete API + seed_demo cmd
  reports/       summary/download API + ReportLab PDF (Tamil fonts)
  fonts/         Noto Sans Tamil (bundled, OFL-licensed)
frontend/
  src/           React app (pages, components, voice extraction)
  nginx.conf     static serving + /api proxy
docker-compose.yml
```

## Screenshots

| Screen | Placeholder |
| --- | --- |
| Dashboard + analytics | `docs/screenshots/dashboard.png` |
| Voice survey | `docs/screenshots/voice-survey.png` |
| Survey register | `docs/screenshots/register.png` |
| Households | `docs/screenshots/households.png` |
| Follow-ups | `docs/screenshots/followups.png` |
| PDF report | `docs/screenshots/report.png` |

*(Add screenshots under `docs/screenshots/` before final submission.)*

## Technology stack

- **Frontend:** React 19, TypeScript, Vite 7
- **Backend:** Django 5.2, Django REST Framework, Gunicorn
- **Database:** SQLite (persistent Docker volume)
- **PDF:** ReportLab 4 with bundled Noto Sans Tamil
- **Speech:** browser Web Speech API (no external AI / API keys)

## Docker installation

Requirements: Docker Engine + Docker Compose v2 (e.g. Docker Desktop, or
`docker-ce` + `docker-compose-plugin` on Linux).

```bash
# Ubuntu/Debian example (may need sudo)
sudo apt-get update
sudo apt-get install docker-ce docker-compose-plugin
```

Docker is **not required** for local development — see the backend/frontend
sections below for non-Docker startup.

## One-command startup

```bash
cd vaani-ai
docker compose up --build
```

Then open **http://localhost:8080**. On first start the backend automatically
runs migrations and seeds anonymous demo data.

To reset demo data (removes **only** records marked `is_demo=True`):

```bash
docker compose exec backend python manage.py seed_demo --reset
```

## Demo instructions

1. Open http://localhost:8080 — the dashboard shows analytics from seeded demo data.
2. Tap **Speak** → choose **தமிழ்** → tap the microphone and speak, **or** tap
   *"Load sample (Tamil · demo)"*.
3. Review the extracted values (edit if needed) → **Review & Confirm** →
   **Confirm & Save**.
4. Open **Register** to see the saved record; **Reports** to download a PDF.
5. **Follow-ups** screen: dashboard cards + voice follow-up updates.

## Tamil voice interaction

The browser must support Web Speech API (Chromium-based browsers, on
localhost/https). Select the language chip (தமிழ் / English / हिंदी) before
speaking.

### Sample survey commands

```
இன்று 20 வீடுகளுக்கு சென்றேன். 10 கர்ப்பிணி பெண்கள் உள்ளனர்.
6 குழந்தைகளுக்கு தடுப்பூசி பின்தொடர்தல் தேவை.
15 பேருக்கு ரத்த அழுத்த பரிசோதனை செய்தேன்.
12 பேருக்கு சர்க்கரை பரிசோதனை செய்தேன்.
2 பேரை மருத்துவமனைக்கு பரிந்துரை செய்தேன்.
```

```
Today I visited 20 households. 10 pregnant women. 6 children need
immunization follow-up. 15 people got blood pressure checked.
```

### Sample follow-up commands

```
HH 125 வீட்டிற்கு இன்று சென்றேன். தடுப்பூசி பின்தொடர்தல் முடிந்துவிட்டது.
HH 125க்கு அடுத்த வாரம் ரத்த அழுத்த பரிசோதனைக்கு பின்தொடர்தல் வேண்டும்.
Household 125 immunization follow-up completed.
```

### Report commands (Reports screen)

```
"generate my weekly report" / "வார அறிக்கை" / "மாத அறிக்கை"
```

## Report generation

- **Reports** screen → pick Daily/Weekly/Monthly, filter by worker/village or a
  custom date range → **Download PDF report**.
- Reports include summary statistics, category detail, daily breakdown, village
  breakdown, follow-up summary and a completeness indicator.
- ReportLab registers the bundled Noto Sans Tamil so Tamil village/worker names
  render correctly.

## Limitations

- Web Speech API is browser-dependent (best in Chromium); a demo/manual fallback
  is always available.
- Survey entries are village-scoped (no per-household survey link).
- Speech extraction is heuristic — the worker always reviews/edits before save.
- The PDF is generated on the fly (not archived to disk).
- This is a demonstration tool, **not** an official government reporting system.

## Security & privacy

- No real personal identifiers are stored — only anonymous household reference
  IDs and minimal follow-up data.
- No external paid API keys are required.
- `.env` files, databases and generated PDFs are git-ignored.
- Demo reset (`seed_demo --reset`) deletes only records with `is_demo=True`.
- Bind to localhost (`127.0.0.1:8080`) by default; no public ports are exposed.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Port 8080 in use | `VAANI_PORT=8081 docker compose up --build` |
| Backend 502 | `docker compose logs backend` |
| Microphone not available | Use the demo/manual input in the Speak screen |
| Tamil not rendering in PDF | Ensure `backend/fonts/NotoSansTamil-Regular.ttf` exists |
| `docker: command not found` | Install Docker Engine + Compose v2 |

---

## Non-Docker local development

Backend:

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_demo
python manage.py runserver 127.0.0.1:8002
```

Frontend:

```bash
cd frontend
npm install
npm run dev   # Vite on :5173, proxies /api → 127.0.0.1:8002
```

Tests:

```bash
cd backend && python manage.py test          # 34 backend tests
cd frontend && npm run build                 # production build
cd frontend && node src/extract.test.ts      # voice extraction tests
cd frontend && node src/followupIntent.test.ts
```

## License

MIT — see [LICENSE](LICENSE).
