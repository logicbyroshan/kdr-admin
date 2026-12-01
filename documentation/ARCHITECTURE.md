# KDR Admin & Backend API — Architecture Specification

**KDR Admin** (`https://admin.kdrsoftwares.in`, repo `https://github.com/logicbyroshan/kdr-admin.git`) houses both the React + TanStack administrative control plane and the Django 5 + DRF backend API (`backend/`).

## Repository Layout

```text
KDR Admin/
├── src/                      # Admin UI (CMS, products, enquiries, mail, KM, RBAC)
├── public/                   # Static admin icons, _headers (`noindex`)
├── scripts/verify-admin.mjs  # Dist artifact, noindex & decoupling verifier
├── backend/                  # Django 5 + DRF API, auth, media, SQLite/PostgreSQL
├── deploy/                   # Hardened Ubuntu VPS release receiver & regression suite
├── infrastructure/           # Nginx config (`kdr-admin.conf`), Docker & deploy guides
├── docs/                     # API, KM, Architecture, CI/CD & Rollback manuals
├── documentation/            # Standalone repo architecture, deploy & cutover docs
├── .github/workflows/        # CI (`backend-ci`, `admin-ci`, `receiver-ci`) & SSH check
├── .agents/                  # Project GRAVITAS discipline & Antigravity hooks
├── Dockerfile                # Admin frontend container (Node 20 -> Nginx 1.27-alpine)
└── docker-compose.yml        # Orchestrates `backend`, `kdr-admin`, and optional `postgres`
```

## Companion Relationship with `KDR Landing`

- **`KDR Landing`** (`https://kdrsoftwares.in`, separate repo `https://github.com/logicbyroshan/kdr-softwares.git`) connects strictly over HTTP/REST to this repository's Django `backend/` (`/api/v1/*` and `/media/*`).
- **Authorized Origins (`backend/kdr_backend/settings.py`)**: `CORS_ALLOW_ALL_ORIGINS = False` with explicit origin allowlists covering `https://kdrsoftwares.in`, `https://www.kdrsoftwares.in`, `https://admin.kdrsoftwares.in`, `https://panel.kdrsoftwares.in`, and local dev ports (`5188`, `5189`, `5173`, `3000`).
- **Endpoint Separation**:
  - Public endpoints (`/api/v1/health/`, `/site-settings/`, `/products/`, `/services/`, `/statistics/`, `/trusted-clients/`, `/portfolio/`, `/testimonials/`, `/faqs/`, `/pricing/`, `/enquiries/`, `/cms/*`, `/sitemap.xml`) serve `KDR Landing`.
  - Control-plane endpoints (`/api/v1/panel/*`) enforce RBAC session authentication, CSRF protection, account lockout, rate throttling, and optional TOTP MFA strictly for `KDR Admin`.
