# KDR Admin (`admin.kdrsoftwares.in`) + Django Backend API

Standalone control-plane UI and shared Django + DRF backend repository for **KDR Softwares**.

> **Admin URL:** [https://admin.kdrsoftwares.in](https://admin.kdrsoftwares.in) *(backwards-compatible with `panel.kdrsoftwares.in`)*  
> **GitHub Remote:** `https://github.com/logicbyroshan/kdr-admin.git`  
> **Public Consumer:** `KDR Landing` (`https://github.com/logicbyroshan/kdr-softwares.git`) connects via REST `/api/v1/*`

---

## Project Layout

- `src/` & `public/` — Admin SPA (CMS, products, leads, KM intelligence, enterprise mail client, RBAC)
- `scripts/verify-admin.mjs` — Dist artifact, `noindex`, and decoupling check
- `backend/` — Django 5 + DRF API, migrations, media storage, and test suite
- `deploy/` — Hardened Ubuntu VPS release receiver & regression tests
- `infrastructure/` — Production Nginx (`kdr-admin.conf`), Docker, and deployment references
- `documentation/` & `docs/` — Architecture, API, KM, CI/CD, and rollback manuals

## Quick Start

```powershell
# 1. Start shared Django backend API (http://127.0.0.1:8000)
cd backend
.\venv\Scripts\python.exe manage.py migrate
.\venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000

# 2. Start KDR Admin UI (http://localhost:5189)
cd ..
npm install
npm run dev
```

## Verification & Containers

```powershell
npm run lint && npm run build && npm run test
docker compose up --build -d
```
