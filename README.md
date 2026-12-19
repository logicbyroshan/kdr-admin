# KDR Base (`admin.kdrsoftwares.in`)

## Runtime boundaries

Start Base before Home. Only the API joins the shared `kdr_public_api` network under the alias `base-api`. Stop Home before removing the Base network. Home uses the public API for content and enquiries. Base uses Django email directly for notifications. Configure SMTP explicitly for delivery.

Compose runs migrations, static collection and conditional bootstrap in the init service before web startup. Back up the database and media before upgrades. Check init logs on failure. Sessions and CSRF cookies are host-only.

Published Compose ports bind to loopback. Use a host TLS reverse proxy that preserves Host, overwrites X-Forwarded-Proto with the actual request scheme and replaces untrusted forwarding headers. Redirect HTTP at the edge. For local development, use the loopback Vite server.

Standalone administrative control-plane UI and Django 5 + DRF backend API for **KDR Softwares** (CMS, Pages, Products, Tools, Services, Pricing, SEO, Enquiries & Leads, Analytics, RBAC, and Audit Logs).

> **Production Domain:** `https://admin.kdrsoftwares.in` *(API also serves `api.kdrsoftwares.in`)*  
> **Default Docker / Local Ports:** Frontend `5189` · Backend `8000`  
> **Auth & Isolation:** Session + CSRF cookies (`HttpOnly`, `SameSite=Lax`), optional TOTP MFA, RBAC roles, `noindex` headers, and fail-closed `SECRET_KEY` when `DJANGO_DEBUG=False`.

---

## KDR 4-Project Ecosystem

The KDR platform consists of **four independently deployable projects** (Mail and KM/CRM have been cleanly separated into **`KDR Mail`** and **`KDR Crust`**):

| Project | Role | Production Domain | Local / Docker Ports | Database |
| :--- | :--- | :--- | :--- | :--- |
| **`KDR Home`** | Public corporate website & SEO/AEO static SPA (consumes `KDR Base` public API) | `kdrsoftwares.in` | Frontend `5188` | None (stateless) |
| **`KDR Base`** *(this repo)* | Core CMS Admin Control Plane, Products/Pricing, Enquiries & Analytics | `admin.kdrsoftwares.in` / `api.kdrsoftwares.in` | UI `5189` · API `8000` | PostgreSQL 16 (`kdr_db`) / SQLite |
| **`KDR Mail`** | Standalone multi-mailbox Webmail, Templates, Signatures & Campaigns | `mail.kdrsoftwares.in` | UI `5190` · API `8001` | PostgreSQL 16 (`kdr_mail_db`) / SQLite |
| **`KDR Crust`** | Standalone KM-powered CRM, Contacts, Companies, Pipeline, Meetings & Calling Desk | `crust.kdrsoftwares.in` | UI `5191` · API `8002` | PostgreSQL 16 (`kdr_crust_db`) / SQLite |

### Current vs. Future Cross-Project Connections

- **Active today (`KDR Base` → `KDR Home`):** `KDR Base` serves public read-only endpoints (`/api/v1/health/`, `/api/v1/site-settings/`, `/api/v1/products/`, `/api/v1/tools/`, `/api/v1/services/`, `/api/v1/pricing/`, `/api/v1/cms/*`, `/sitemap.xml`, `/media/*`) and rate-limited `POST /api/v1/enquiries/` for `KDR Home`.

---

## Project Layout

- `src/` — React 19 + TypeScript + Tailwind CSS admin UI (Dashboard, Pages, Products, Tools, Services, Navigation, SEO, Enquiries, Popups, Pricing, Analytics, Settings, Users, Audit Logs)
- `backend/` — Django 5 + DRF API (`kdr_backend/`), modular apps under `apps/`, `Dockerfile`, `docker-entrypoint.sh`, `requirements.txt`
- `scripts/verify-admin.mjs` — Dist verification, `noindex`, and isolation check
- `Dockerfile`, `nginx.conf.template`, `docker-compose.yml` — Full standalone 3-container production stack (`db`, `backend`, `kdr-admin`)
- `deploy/`, `documentation/`, `infrastructure/` — Release scripts, architecture docs, and Nginx site templates

---

## Database & Migrations

- **Local dev:** Uses SQLite (`backend/db.sqlite3`) by default when `DATABASE_URL` and `POSTGRES_*` are unset.
- **Docker production:** Uses `postgres:16-alpine` (`kdr-postgres`, persistent volume `kdr_postgres_data`) plus persistent `/app/media` (`kdr_backend_media`) and `/app/staticfiles` (`kdr_backend_static`).
- **On container boot (`backend/docker-entrypoint.sh`):**
  1. Runs `python manage.py migrate --noinput`
  2. Runs `python manage.py collectstatic --noinput`
  3. Bootstraps super-admin via `bootstrap_admin` when `ADMIN_PASSWORD` is provided and either the user does not exist yet or `BOOTSTRAP_ADMIN_ON_START=true`
  4. Seeds initial CMS data (`seed_cms_defaults`) automatically when `AUTO_SEED_DEFAULTS=true` and zero products exist
  5. Starts `gunicorn kdr_backend.wsgi:application`

---

## Environment Variables (`.env.example`)

| Variable | Required | Default / Example | Purpose |
| :--- | :--- | :--- | :--- |
| `DJANGO_SECRET_KEY` | Yes (prod) | `openssl rand -hex 32` | Django cryptographic key (`DJANGO_DEBUG=False` requires non-placeholder key) |
| `POSTGRES_DB` / `POSTGRES_USER` / `POSTGRES_PASSWORD` | Yes (Docker) | `kdr_db` / `kdr_user` | PostgreSQL database credentials |
| `FRONTEND_PORT` / `BACKEND_PORT` | No | `5189` / `8000` | Exposed host ports |
| `DJANGO_DEBUG` | No | `False` | Keep `False` in production |
| `DJANGO_SECURE_SSL_REDIRECT` | No | `True` | Set `False` only for plain `http://localhost` Docker testing |
| `DJANGO_ALLOWED_HOSTS` | No | includes `localhost,backend,admin.kdrsoftwares.in,...` | Allowed HTTP `Host` headers |
| `PANEL_PUBLIC_URL` | No | `https://admin.kdrsoftwares.in` | Public origin URL of `KDR Base` |
| `ADMIN_USERNAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` | First boot | `kdr_admin` / `contact@kdrsoftwares.in` | Auto-created initial Super Admin (min 10 chars) |
| `AUTO_SEED_DEFAULTS` | No | `true` | Seed CMS defaults on empty DB |

---

## Standalone Docker Deployment

```bash
cp .env.example .env
# Edit .env with strong DJANGO_SECRET_KEY, POSTGRES_PASSWORD, and ADMIN_PASSWORD
docker compose up -d --build
```

Verify health:

```bash
curl http://127.0.0.1:8000/api/v1/health/   # {"status":"ok","service":"kdr-base"}
curl http://127.0.0.1:5189/healthz          # Nginx frontend health
```

> **Plain `http://localhost` test note:** Set `DJANGO_SECURE_SSL_REDIRECT=False` in `.env` if testing Docker locally without an HTTPS terminator in front; restore `True` behind production TLS.

---

## Local Development & Verification

```bash
# Backend (port 8000)
cd backend
python -m venv venv
# Activate venv, then:
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_cms_defaults
python manage.py check --deploy
python manage.py test
python manage.py runserver 127.0.0.1:8000

# Frontend (port 5189)
cd ..
npm install
npm run lint
npm run build
npm run test
npm run dev
```
