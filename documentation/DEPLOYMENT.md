# KDR Admin & Backend API — Deployment & Local Runtime Guide

## 1. Local Development

Run the Django API and Admin frontend from within this repository:

```powershell
# Terminal 1 — Django Backend API (http://127.0.0.1:8000)
cd backend
.\venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000

# Terminal 2 — KDR Admin UI (http://localhost:5189)
npm install
npm run dev
```

## 2. Independent Verification

```powershell
# Admin frontend checks
npm run lint
npm run build
npm run test

# Backend Django checks & tests
cd backend
.\venv\Scripts\python.exe -m compileall -q apps kdr_backend
.\venv\Scripts\python.exe manage.py check
.\venv\Scripts\python.exe manage.py makemigrations --check --dry-run
.\venv\Scripts\python.exe manage.py test -v 2

# VPS receiver security tests (Linux / Git Bash)
bash deploy/tests/test_receiver_security.sh
```

## 3. Containers & Production Hosting

- `docker compose up --build -d` launches `backend` (`:8000`) and `kdr-admin` (`:5189`). Add `--profile postgres` to enable PostgreSQL.
- Reference Nginx vhost: [`../infrastructure/nginx/kdr-admin.conf`](../infrastructure/nginx/kdr-admin.conf) (enforces `X-Robots-Tag: noindex, nofollow, noarchive` and `X-Frame-Options: DENY`).
- Hardened Ubuntu VPS release scripts reside in [`../deploy/`](../deploy/). Note that `deploy/server/validate-release.sh` expects a combined `frontend-*.tar.gz` landing bundle alongside `backend-*.tar.gz` when using the legacy monolithic VPS receiver.
