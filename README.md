# KDR Admin (`admin.kdrsoftwares.in`) + Django Backend API

Standalone administrative control-plane UI and Django + DRF backend repository for **KDR Softwares**.

> **Admin URL:** [https://admin.kdrsoftwares.in](https://admin.kdrsoftwares.in) *(backwards-compatible with `panel.kdrsoftwares.in`)*  
> **This Repository:** `https://github.com/logicbyroshan/kdr-admin.git` (`main`)  
> **Companion Public Website Repository:** `KDR Landing` — `https://github.com/logicbyroshan/kdr-softwares.git` (`https://kdrsoftwares.in`)

---

## Companion Architecture (`KDR Admin` ↔ `KDR Landing`)

`KDR Admin` owns the Django backend (`backend/`), database, authentication, CMS, Knowledge Management, and Mail systems, while **`KDR Landing`** is hosted and developed in its own separate repository (`logicbyroshan/kdr-softwares.git`):

| Boundary | Details |
| :--- | :--- |
| **Public API Served to `KDR Landing`** | Exposes unauthenticated read endpoints (`/api/v1/health/`, `/api/v1/site-settings/`, `/api/v1/products/`, `/api/v1/services/`, `/api/v1/statistics/`, `/api/v1/trusted-clients/`, `/api/v1/portfolio/`, `/api/v1/testimonials/`, `/api/v1/faqs/`, `/api/v1/pricing/`, `/api/v1/cms/*`, `/sitemap.xml`, `/media/*`) and throttled `POST /api/v1/enquiries/`. |
| **Admin Control-Plane Isolation** | All `/api/v1/panel/*` endpoints require authenticated RBAC session + CSRF + optional TOTP MFA. Anonymous/public callers from `KDR Landing` are blocked (`401`/`403`). Admin UI enforces `noindex, nofollow, noarchive` and `X-Frame-Options: DENY`. |
| **CORS & CSRF Configuration** | [backend/kdr_backend/settings.py](./backend/kdr_backend/settings.py) enforces `CORS_ALLOW_ALL_ORIGINS = False` with explicit origin allowlists (`http://localhost:5188`, `http://localhost:5189`, `https://kdrsoftwares.in`, `https://www.kdrsoftwares.in`, `https://admin.kdrsoftwares.in`, `https://panel.kdrsoftwares.in`). |
| **CMS & Lead Workflow** | Pages, SEO configs, products, services, and blog articles published in **`KDR Admin`** serve live to **`KDR Landing`**; customer enquiries submitted on **`KDR Landing`** create CRM leads & acknowledgements inside **`KDR Admin`**. |

See [`documentation/ARCHITECTURE.md`](./documentation/ARCHITECTURE.md), [`documentation/DEPLOYMENT.md`](./documentation/DEPLOYMENT.md), and [`documentation/MIGRATION_CHECKLIST.md`](./documentation/MIGRATION_CHECKLIST.md) for full details.

---

## Project Layout

- `src/` & `public/` — Admin SPA (CMS, products, leads, KM intelligence, enterprise mail client, RBAC)
- `scripts/verify-admin.mjs` — Dist artifact, `noindex`, and decoupling check
- `backend/` — Django 5 + DRF API, migrations, media storage, and 45-test regression suite
- `deploy/` — Hardened Ubuntu VPS release receiver & 104-check security suite
- `infrastructure/` — Production Nginx (`kdr-admin.conf`), Docker, and deployment references
- `documentation/` & `docs/` — Cross-project architecture, API, KM, CI/CD, and rollback manuals
- `.github/workflows/ci.yml` — Backend (`backend-ci`), Admin (`admin-ci`), and Receiver (`receiver-ci`) pipelines
- `.agents/` — Workspace GRAVITAS discipline & hooks

## Quick Start

```powershell
# 1. Start Django backend API (http://127.0.0.1:8000) — serves both KDR Admin and KDR Landing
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
