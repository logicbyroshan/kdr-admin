# KDR Admin & Backend API — Architecture Specification

**KDR Admin** (`https://admin.kdrsoftwares.in`) houses both the React + TanStack administrative control plane and the Django 5 + DRF backend API (`backend/`).

## Repository Layout

```text
KDR Admin/
├── src/                    # Admin UI (CMS, products, enquiries, mail, KM, RBAC)
├── public/                 # Static admin icons, _headers (`noindex`)
├── scripts/verify-admin.mjs # Dist artifact, noindex & decoupling verifier
├── backend/                # Django 5 + DRF API, auth, media, SQLite/PostgreSQL
├── deploy/                 # Hardened Ubuntu VPS release receiver & regression suite
├── infrastructure/         # Nginx config (`kdr-admin.conf`), Docker & deploy guides
├── docs/                   # API, KM, Architecture, CI/CD & Rollback manuals
├── documentation/          # Standalone repo architecture & cutover docs
├── .github/workflows/      # CI (`backend-ci`, `admin-ci`, `receiver-ci`) & SSH check
├── .agents/                # Project GRAVITAS discipline & Antigravity hooks
├── Dockerfile              # Admin frontend container (Node 20 -> Nginx 1.27-alpine)
└── docker-compose.yml      # Orchestrates `backend`, `kdr-admin`, and optional `postgres`
```

## External Client Coupling (`KDR Landing`)

- The public corporate website (`KDR Landing`, separate repo `https://github.com/logicbyroshan/kdr-softwares.git`) connects strictly over REST HTTP (`/api/v1/public/*`, `/api/v1/products/*`, `/api/v1/services/*`, `/api/v1/enquiries/`, `/api/v1/cms/*`, `/sitemap.xml`) and `/media/*`.
- `backend/kdr_backend/settings.py` authorizes `https://kdrsoftwares.in`, `https://www.kdrsoftwares.in`, `https://admin.kdrsoftwares.in`, and backwards-compatible `https://panel.kdrsoftwares.in`.
