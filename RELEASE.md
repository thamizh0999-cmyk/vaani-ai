# Release checklist

Use this before any demo or submission.

## Pre-submission
- [ ] `cd backend && python manage.py test` → 34 tests pass
- [ ] `cd frontend && npm run build` → clean production build
- [ ] `cd frontend && node src/extract.test.ts` and `node src/followupIntent.test.ts` pass
- [ ] `python manage.py seed_demo --reset` reseeds without touching non-demo data
- [ ] PDF download works, including a Tamil-named village (`மேலூர்`)
- [ ] No secrets staged: `git diff --cached --name-only | grep -E '(\.env$|db\.sqlite3|\.pdf$)'` is empty
- [ ] `.env` is NOT committed; only `.env.example` is present
- [ ] `docker compose up --build` works on a machine with Docker (if available)

## Demo walkthrough
- [ ] Dashboard loads with "DEMO DATA" badge and analytics
- [ ] Speak screen: Tamil demo sample → extract → confirm → save → record appears in Register
- [ ] Household register: search, create, history, deactivate
- [ ] Follow-ups: dashboard cards, filters, status actions, voice update
- [ ] Reports: period selector, filters, download PDF
- [ ] Browser refresh does not lose saved data

## Before publishing (requires explicit approval)
- [ ] Review `git log` and staged diff for accidental secrets
- [ ] `git remote add origin <repo-url>` and `git push -u origin main`
- [ ] Confirm LICENSE (MIT) and README are accurate
- [ ] Add screenshots under `docs/screenshots/`
