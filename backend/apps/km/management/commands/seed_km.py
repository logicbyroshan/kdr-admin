import json
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.utils import timezone
from apps.km.models import (
    KMCollection,
    KMArticle,
    KMRevision,
    KMRelationship,
)

User = get_user_model()


class Command(BaseCommand):
    help = 'Seeds authentic, verified KDR Softwares Knowledge Base content.'

    def handle(self, *args, **options):
        self.stdout.write('Seeding KDR Softwares Knowledge Management Platform...')

        admin_user = User.objects.filter(is_superuser=True).first()
        if not admin_user:
            admin_user = User.objects.create_superuser('admin', 'admin@kdrsoftwares.in', 'Admin@12345')

        # 1. Collections
        collections_data = [
            {'slug': 'company', 'name': 'Company & Standards', 'icon': 'Building2', 'description': 'Corporate guidelines, brand identity, and operational values.'},
            {'slug': 'products', 'name': 'Products & Platforms', 'icon': 'Package', 'description': 'CardFlow, VidyaFlow, PrintFlow, EazeFlow, and Web Services.'},
            {'slug': 'architecture', 'name': 'Technical Architecture', 'icon': 'Layers', 'description': 'Monorepo, Django REST design, React patterns, and Mermaid diagrams.'},
            {'slug': 'apis', 'name': 'APIs & Integrations', 'icon': 'Code', 'description': 'REST API endpoints, authentication, schemas, and parameter references.'},
            {'slug': 'database', 'name': 'Database & Models', 'icon': 'Database', 'description': 'PostgreSQL schemas, ORM models, indexes, and retention policies.'},
            {'slug': 'infrastructure', 'name': 'Infrastructure & Servers', 'icon': 'Server', 'description': 'VPS topology, Nginx proxy, Gunicorn, Redis, and Cloudflare rules.'},
            {'slug': 'deployments', 'name': 'Deployments & Releases', 'icon': 'GitBranch', 'description': 'Release workflows, zero-downtime deployment, and rollback SOPs.'},
            {'slug': 'config', 'name': 'Configuration Registry', 'icon': 'Sliders', 'description': 'Environment variables, configuration keys, and safe placeholders.'},
            {'slug': 'troubleshooting', 'name': 'Troubleshooting Runbooks', 'icon': 'Wrench', 'description': 'Diagnoses, symptoms, root causes, and verified resolutions.'},
            {'slug': 'incidents', 'name': 'Incidents & Postmortems', 'icon': 'AlertOctagon', 'description': 'Incident timelines, impacts, root causes, and preventive actions.'},
            {'slug': 'sops', 'name': 'Standard Operating Procedures', 'icon': 'FileText', 'description': 'Step-by-step repeatable operational runbooks and checklists.'},
            {'slug': 'decisions', 'name': 'Decision Records (ADRs)', 'icon': 'Scale', 'description': 'Historical architecture decisions, trade-offs, and rationale.'},
        ]

        collections_map = {}
        for idx, col in enumerate(collections_data, 1):
            obj, _ = KMCollection.objects.update_or_create(
                slug=col['slug'],
                defaults={
                    'name': col['name'],
                    'icon': col['icon'],
                    'description': col['description'],
                    'display_order': idx,
                    'is_system': True,
                    'visibility': 'company_wide',
                },
            )
            collections_map[col['slug']] = obj

        # 2. Articles
        articles_data = [
            # Product: CardFlow
            {
                'slug': 'cardflow-system-specification',
                'title': 'CardFlow — Commercial ID Card Data Management Specification',
                'summary': 'Architectural blueprint, tenant data isolation, photo biometric QA, and CorelDRAW export pipeline.',
                'collection_slug': 'products',
                'record_type': 'tech_doc',
                'product_slug': 'cardflow',
                'status': 'published',
                'is_verified': True,
                'is_pinned': True,
                'tags': ['cardflow', 'multi-tenant', 'postgres', 'biometrics', 'coreldraw'],
                'metadata': {
                    'product_version': '2.4.0',
                    'verified_production_cards': '100,000+',
                    'target_users': 'Commercial ID card printing agencies',
                    'implemented_status': 'Implemented & Verified in Production',
                },
                'content': """# CardFlow — Commercial ID Card Data Management Specification

CardFlow is an enterprise ID-card data intake, verification, and pre-press automation platform engineered specifically for commercial printing agencies in India.

## 1. Verified Production Milestone
CardFlow has processed **over 100,000 real production ID cards** across multiple commercial printing operations.

## 2. Core Operational Capabilities
- **Multi-Tenant Organization Hierarchy**:
  - `Owner`: Organization creator with ultimate control.
  - `Admin`: Up to 10 admins per organization; manages staff, clients, and templates.
  - `Assistant`: Up to 100 assistants per admin; enters data and matches photos with restricted export access.
- **Dynamic Field Schemas**:
  - Custom data tables with flexible schemas (Text, Roll Number, Blood Group, Emergency Contact, Route, Class, Section).
  - Validation rules preventing duplicates on unique identifier fields.
- **Photo Intake & Biometric QA Studio**:
  - Auto-extraction of embedded images from Microsoft Word (`.docx`) and Excel (`.xlsx`).
  - Face detection alignment (35x45mm standard aspect ratio) with automatic DPI warning.
  - Crop coordinate persistence and non-destructive image processing.
- **Pre-Press Export Packages**:
  - Generates structured CSV/Excel bundles matching CorelDRAW Print Merge specifications.
  - Numbered and normalized image folders linked to database primary keys.

```mermaid
graph TD
    A[Client School Data / Photos] --> B[CardFlow Data Intake Engine]
    B --> C{Validation & Duplicate Check}
    C -->|Pass| D[Biometric Photo QA Studio]
    C -->|Fail| E[Data Error Quarantine]
    D --> F[Approved Dataset]
    F --> G[CorelDRAW Print Merge Package]
    F --> H[PrintFlow Imposition Engine]
```
""",
            },
            # Product: VidyaFlow
            {
                'slug': 'vidyaflow-system-specification',
                'title': 'VidyaFlow — AI-First School Management Platform Specification',
                'summary': 'Student lifecycle, attendance alerts, fee collection, marks grading engine, and AI integrations.',
                'collection_slug': 'products',
                'record_type': 'tech_doc',
                'product_slug': 'vidyaflow',
                'status': 'published',
                'is_verified': True,
                'is_pinned': True,
                'tags': ['vidyaflow', 'school-erp', 'attendance', 'pos', 'cbse'],
                'metadata': {
                    'product_version': '1.2.0',
                    'compliance': 'CBSE Grading Guidelines 2026',
                    'implemented_status': 'Implemented & Deployed',
                },
                'content': """# VidyaFlow — AI-First School Management Platform

VidyaFlow is a modern school and campus ERP developed for educational institutions across Madhya Pradesh.

## 1. Implemented Modules
- **Student Information System (SIS)**:
  - Complete admission records, guardian details, blood group, transport route, and document vault.
- **Attendance & Communication Engine**:
  - Instant mobile attendance marking with real-time automated SMS/WhatsApp alerts to parents on student absence.
- **Fee Management & Counter POS**:
  - Multi-head fee scheduling (Tuition, Transport, Lab, Annual).
  - Instant receipt generation with QR verification codes for counter fee collections.
- **CBSE Examination & Grading Engine**:
  - Periodic assessment, half-yearly, and annual mark sheets compliant with CBSE grading tables.

## 2. Planned Modules (Roadmap)
- AI Teacher Assistant for lesson plan generation.
- RFID automated gate attendance integration.
""",
            },
            # Architecture: Monorepo & System Architecture
            {
                'slug': 'system-architecture-overview',
                'title': 'KDR Softwares — System & Repository Architecture',
                'summary': 'Comprehensive architecture covering React 19 SPA, Django 5 REST backend, and Nginx reverse proxy topology.',
                'collection_slug': 'architecture',
                'record_type': 'architecture',
                'product_slug': 'corporate',
                'status': 'published',
                'is_verified': True,
                'is_pinned': True,
                'tags': ['architecture', 'monorepo', 'django', 'react', 'nginx'],
                'metadata': {
                    'frontend_framework': 'React 19 / TypeScript / Vite',
                    'backend_framework': 'Django 5.2 / Django REST Framework',
                    'database': 'PostgreSQL 15 (Prod) / SQLite (Dev)',
                },
                'content': """# System & Repository Architecture

The KDR Softwares platform follows a clean decoupled monorepo architecture:

```mermaid
graph LR
    Browser[Public Website / Admin Panel] -->|HTTPS / WAF| Cloudflare[Cloudflare CDN & Edge]
    Cloudflare -->|SSL Strict| Nginx[Nginx Reverse Proxy :443]
    Nginx -->|/api/v1/*| Gunicorn[Gunicorn WSGI :8000]
    Gunicorn --> Django[Django 5.2 REST Framework]
    Django --> PostgreSQL[(PostgreSQL 15 Database)]
    Django --> Redis[(Redis 7 Cache / Throttles)]
    Nginx -->|/* static| WebDist[Frontend Dist Bundle]
```

## Repository Structure
- `frontend/`: Public corporate portal (`kdrsoftwares.in`) built with React 19, Tailwind CSS, and Vite.
- `admin/`: Custom administration console (`panel.kdrsoftwares.in`) built with TanStack Query and RBAC guards.
- `backend/`: Django REST backend serving versioned APIs at `/api/v1/`.
- `docs/`: Technical manuals, API schemas, and deployment playbooks.
""",
            },
            # Infrastructure: VPS Topology
            {
                'slug': 'infrastructure-vps-topology',
                'title': 'Production Infrastructure & Server Topology',
                'summary': 'Hardware specifications, OS configuration, systemd services, and Cloudflare network topology.',
                'collection_slug': 'infrastructure',
                'record_type': 'infrastructure',
                'product_slug': 'infrastructure',
                'status': 'published',
                'is_verified': True,
                'tags': ['vps', 'ubuntu', 'nginx', 'gunicorn', 'cloudflare', 'ssl'],
                'metadata': {
                    'os': 'Ubuntu 22.04 LTS x86_64',
                    'cpu': '4 vCPU (KVM)',
                    'ram': '8 GB ECC RAM',
                    'storage': '160 GB NVMe SSD',
                    'provider': 'VPS Host (India Central)',
                },
                'content': """# Production Infrastructure & Server Topology

## 1. Server Specifications
- **Operating System**: Ubuntu 22.04 LTS (Jammy Jellyfish)
- **CPU**: 4 vCPU KVM Dedicated Compute
- **Memory**: 8 GB ECC RAM
- **Storage**: 160 GB NVMe Storage
- **Firewall**: UFW restricted to Ports 22 (SSH key-only), 80 (HTTP redirect), and 443 (HTTPS)

## 2. Core Service Topology
- `nginx.service`: Front-line web server handling TLS termination and static prerendered files.
- `gunicorn.service`: WSGI application server running 5 workers (`(2 * 4) + 1 = 9 max, 5 assigned`).
- `postgresql.service`: PostgreSQL 15 database instance with connection pooling.
- `redis-server.service`: In-memory cache for IP rate-limiting and user session tracking.

## 3. Cloudflare Configuration
- **SSL/TLS Mode**: Full (Strict) with Cloudflare Origin CA certificate.
- **Security Level**: Medium with WAF Bot Fight Mode enabled.
- **Auto Minify**: HTML, CSS, and JS enabled.
- **Cache Rules**: `/assets/*` cached at Edge for 30 days.
""",
            },
            # Deployments: Release SOP
            {
                'slug': 'deployment-and-release-sop',
                'title': 'Production Deployment & Zero-Downtime Release SOP',
                'summary': 'Step-by-step production release workflow: dev branch verification, test pass, migration check, and service reload.',
                'collection_slug': 'deployments',
                'record_type': 'deployment',
                'product_slug': 'corporate',
                'status': 'published',
                'is_verified': True,
                'tags': ['deployment', 'release', 'git', 'gunicorn', 'nginx'],
                'metadata': {
                    'git_workflow': 'dev -> test -> verify -> merge to main -> deploy',
                    'downtime_expected': '0 seconds (graceful reload)',
                },
                'content': """# Production Deployment & Zero-Downtime Release SOP

## Pre-Release Verification Checklist
1. All changes committed to branch `dev`.
2. Run backend tests: `cd backend && python manage.py test` (must pass 100%).
3. Run frontend builds:
   - `cd frontend && npm run build`
   - `cd admin && npm run build`
4. Verify database migrations: `python manage.py showmigrations`.

## Deployment Sequence
```bash
# 1. Pull verified release into deployment working copy
git checkout main
git merge dev
git push origin main

# 2. Activate Python virtual environment and run migrations
cd /var/www/kdrsoftwares/backend
source venv/bin/activate
pip install -r requirements.txt
python manage.py migrate --noinput
python manage.py collectstatic --noinput

# 3. Graceful Gunicorn reload
sudo systemctl reload gunicorn

# 4. Verify health check
curl -f https://kdrsoftwares.in/api/v1/health/
```

## Rollback Procedure
If health check fails, rollback immediately:
```bash
git checkout <previous_stable_commit>
sudo systemctl restart gunicorn
```
""",
            },
            # Config Registry: Safe Placeholders
            {
                'slug': 'configuration-registry-blueprint',
                'title': 'Configuration Registry & Environment Variables Blueprint',
                'summary': 'Authoritative reference of all environment variables, purposes, formats, and safe placeholders (Zero Secrets Stored).',
                'collection_slug': 'config',
                'record_type': 'config',
                'product_slug': 'corporate',
                'status': 'published',
                'is_verified': True,
                'tags': ['config', 'environment', 'env', 'security'],
                'metadata': {
                    'secret_policy': 'Never commit secrets to repository or KM',
                    'total_variables_tracked': 12,
                },
                'content': """# Configuration Registry & Environment Variables Blueprint

> **CRITICAL SECURITY RULE**: Never store live production secrets, private keys, or passwords in Knowledge Management. Always use safe sanitized placeholders.

## Backend Environment Variables (`backend/.env`)

| Variable Name | Required | Safe Example Placeholder | Description |
| :--- | :--- | :--- | :--- |
| `DJANGO_SECRET_KEY` | Yes | `django-insecure-replace-with-64-char-random-key` | Cryptographic signing key |
| `DJANGO_DEBUG` | Yes | `False` | Debug mode switch (must be False in Prod) |
| `DJANGO_ALLOWED_HOSTS` | Yes | `kdrsoftwares.in,panel.kdrsoftwares.in,127.0.0.1` | Whitelisted Host headers |
| `DATABASE_URL` | Yes | `postgresql://kdr_user:PASSWORD@127.0.0.1:5432/kdr_db` | PostgreSQL connection string |
| `REDIS_URL` | Optional | `redis://127.0.0.1:6379/1` | Redis caching & throttle backend |
| `CORS_ALLOWED_ORIGINS` | Yes | `https://kdrsoftwares.in,https://panel.kdrsoftwares.in` | Whitelisted cross-origin domains |
| `EMAIL_HOST` | Optional | `smtp.resend.com` | SMTP gateway host |
| `EMAIL_PORT` | Optional | `587` | SMTP port |
| `EMAIL_HOST_USER` | Optional | `resend` | SMTP username |
| `EMAIL_HOST_PASSWORD` | Optional | `re_SafeExampleKey_xxxxxxxx` | SMTP password / API token |

## Frontend Environment Variables (`frontend/.env`)

| Variable Name | Required | Safe Example Placeholder | Description |
| :--- | :--- | :--- | :--- |
| `VITE_BACKEND_URL` | Yes | `https://kdrsoftwares.in` | API base URL for public website |
| `VITE_SITE_URL` | Yes | `https://kdrsoftwares.in` | Canonical public origin |
""",
            },
            # Troubleshooting: Vite Proxy
            {
                'slug': 'troubleshooting-vite-proxy-econnrefused',
                'title': 'Troubleshooting: Vite Dev Proxy ECONNREFUSED Resolution',
                'summary': 'Diagnosis and resolution when Vite development server proxy target fails with connection refused.',
                'collection_slug': 'troubleshooting',
                'record_type': 'troubleshooting',
                'product_slug': 'corporate',
                'status': 'published',
                'is_verified': True,
                'tags': ['troubleshooting', 'vite', 'proxy', 'econnrefused', 'django'],
                'metadata': {
                    'symptom': 'HTTP 500 ECONNREFUSED in browser console on /api/v1/ requests',
                    'root_cause': 'Vite config targeted port 8015 while Django ran on port 8000',
                    'resolved_in_commit': 'e1c1c19',
                },
                'content': """# Troubleshooting: Vite Dev Proxy ECONNREFUSED Resolution

## 1. Symptoms
When running `npm run dev` in `frontend` or `admin`, requests to `/api/v1/` fail immediately with:
`[vite] http proxy error: /api/v1/cms/bootstrap/ -> ECONNREFUSED 127.0.0.1:8015`

## 2. Root Cause
`vite.config.ts` was hardcoded to `http://127.0.0.1:8015`, whereas the standard Django development server executes on port `8000` via `python manage.py runserver`.

## 3. Verified Resolution
Update `vite.config.ts` in both `frontend/` and `admin/`:
```typescript
server: {
  proxy: {
    '/api': {
      target: process.env.VITE_BACKEND_URL || 'http://127.0.0.1:8000',
      changeOrigin: true,
      secure: false,
    },
  },
}
```
""",
            },
            # ADR: Architecture Decision Record
            {
                'slug': 'adr-001-django-backend-selection',
                'title': 'ADR-001: Selection of Django & DRF for Corporate Platform Backend',
                'summary': 'Decision rationale for selecting Django 5 + Django REST Framework over FastAPI and Node.js for KDR Softwares.',
                'collection_slug': 'decisions',
                'record_type': 'decision',
                'product_slug': 'corporate',
                'status': 'published',
                'is_verified': True,
                'tags': ['adr', 'decision', 'django', 'drf', 'python'],
                'metadata': {
                    'adr_id': 'ADR-001',
                    'adr_status': 'Accepted',
                    'date_decided': '2026-11-12',
                    'decision_maker': 'Principal Software Architect',
                },
                'content': """# ADR-001: Selection of Django & DRF for Corporate Platform Backend

## Context & Problem
KDR Softwares needed a robust, maintainable backend to serve the corporate portal, custom admin console, CMS, and lead generation pipeline with high security, built-in migration management, and role-based permissions.

## Options Considered
1. **Node.js (Express / NestJS)**: Fast I/O, but requires assembling ORM, migration tooling, security policies, and RBAC from disparate third-party packages.
2. **FastAPI (Python)**: High asynchronous throughput, but lacks mature built-in admin, robust ORM migrations, and session management out of the box.
3. **Django 5.2 + Django REST Framework (DRF)**: Batteries-included enterprise framework with battle-tested ORM, rock-solid schema migrations, built-in authentication, and clean serializers.

## Decision
Adopt **Django 5.2 + DRF** as the primary backend technology.

## Consequences & Trade-offs
- **Positive**: Reliable schema migrations, built-in security (CSRF, XSS, SQL injection protection), clean model validation, unified ORM for PostgreSQL and SQLite.
- **Negative**: Slightly higher memory baseline compared to bare ASGI frameworks (mitigated with Gunicorn worker optimization).
""",
            },
            # Company Overview & Product Ecosystem
            {
                'slug': 'kdr-softwares-company-and-ecosystem',
                'title': 'KDR Softwares — Company Overview, Product Ecosystem & Workflows',
                'summary': 'Complete overview of KDR Softwares (Indore, India), all flagship software products, web services, customer segments, cross-product bundles, and onboarding/support workflows.',
                'collection_slug': 'company',
                'record_type': 'product_overview',
                'product_slug': 'corporate',
                'status': 'published',
                'is_verified': True,
                'is_pinned': True,
                'tags': ['company', 'ecosystem', 'products', 'onboarding', 'support'],
                'metadata': {
                    'fact_status': 'confirmed',
                    'source': 'KDR Corporate Documentation',
                    'headquarters': 'Indore, Madhya Pradesh, India',
                },
                'content': """# KDR Softwares — Company & Product Ecosystem

KDR Softwares builds focused, affordable software systems and web platforms for commercial printing agencies, educational institutions, photo/CSC centers, and growing Indian businesses.

## 1. Product & Service Portfolio
1. **CardFlow**: Multi-organization ID card data & photo management platform for printing agencies (Desktop + Android companion).
2. **PrintFlow**: Editable-PDF ID card field mapping, barcode/QR injection, and multi-up PVC sheet imposition engine complementing CardFlow.
3. **VidyaFlow**: AI-first school management & campus ERP built on Django, React + TypeScript, and PostgreSQL.
4. **EazeFlow**: 100-utility image, passport photo, target-KB compression, and document toolkit (Web + offline Windows desktop app).
5. **KDR Web Services**: Custom school websites, printing shop / CSC websites, managed SSL hosting, maintenance, and VidyaFlow website bundles.

## 2. How KDR Products Work Together (Cross-Product Ecosystems)
- **For ID Card Printing Agencies**: Agencies collect student/staff rows and portraits cleanly across institutions using **CardFlow** (Desktop + Android field collection), then feed verified CSV + ZIP photo exports into **PrintFlow** to detect editable PDF placeholders and generate ready-to-print 10-up / 25-up PVC sheets. Agencies also use **EazeFlow** for quick passport crops and image target-KB resizing.
- **For Schools & Educational Trusts**: A school uses **KDR Web Services** for a mobile-first institutional public website (`notices`, `admissions enquiry`, `results portal`), **VidyaFlow** for daily student lifecycle / attendance / fee POS / CBSE report cards, and **EazeFlow** + **CardFlow** exports for student/staff identity preparation. Eligible bundled school or partner deals can include **EazeFlow free-first-year or discounted bundle access** upon verification with Sales.

## 3. Customer Onboarding & Support Workflow
1. **Qualification & Demo**: Captured on `kdrsoftwares.in` enquiry form -> routed automatically to `admin@kdrsoftwares.in` / `sales@kdrsoftwares.in`.
2. **Workspace Provisioning**: Setup of organization account, role hierarchy, initial data import (CSV/XLSX/legacy register migration), and training.
3. **Ongoing Support**: Handled via `support@kdrsoftwares.in`, WhatsApp desk, and KDR Knowledge Base runbooks.
""",
            },
            # CardFlow Deep User & Technical Operations Guide
            {
                'slug': 'cardflow-complete-operations-and-sync-guide',
                'title': 'CardFlow — Roles, Organization Admin, Imports/Exports & Sync Architecture',
                'summary': 'Operational user guide covering Owner/Admin/Assistant permissions, 5,000-row/30-column table limits, CSV/XLSX/Google Sheets/DOCX/PDF/ZIP workflows, Desktop + Android sync.',
                'collection_slug': 'products',
                'record_type': 'tech_doc',
                'product_slug': 'cardflow',
                'status': 'published',
                'is_verified': True,
                'tags': ['cardflow', 'roles', 'import', 'export', 'android', 'desktop', 'sync', 'onboarding'],
                'metadata': {
                    'fact_status': 'confirmed',
                    'source': 'CardFlow Functional & Sync Specification',
                },
                'content': """# CardFlow — Complete User & Technical Operations Guide

## 1. How to Create a New CardFlow Organization & Roles
1. Log in as the agency **Owner** account.
2. Navigate to **Organizations -> Create Organization**, enter the client school or company name, academic/batch cycle, and assign an initial table schema.
3. Delegate team access safely using the 3-tier hierarchy:
   - **Owner**: Agency master controller; manages billing scope, creates Organizations, creates/removes Admins, and oversees all exports.
   - **Admin** *(up to 10 Admins per organization)*: Configures dynamic columns, approves verified data rows, assigns Assistants, and exports final packages.
   - **Assistant** *(up to 100 Assistants per Admin)*: Enters/edits assigned school rows and captures/links portraits via Desktop or Android companion without destructive deletion or final master export privileges.

## 2. Dynamic Tables, Columns & Limits
- Each data table supports up to **30 custom columns** (Text, Number, Roll No., Class/Section, Blood Group, Bus Route, Phone, Dedicated Photo Field) and up to **5,000 records per table**.
- Built-in duplicate guard checks unique identifiers before approving records for print.

## 3. Supported Imports & Exports
- **Imports**: `.csv`, `.xlsx` (Excel spreadsheets), **Google Sheets** sync workflows, **Photo Folder / `.zip` photo archives** matched by filename/ID, and extraction from `.docx` Word / `.pdf` tables & embedded portraits.
- **Exports**: Verified CSV/XLSX merge sheets, structured `.docx` / `.pdf` proof sheets, CorelDRAW Print Merge bundles, and PrintFlow-ready ZIP packages where every portrait filename maps cleanly to its record primary key.

## 4. Desktop Application, Android Companion & API Sync
- **Desktop Application**: Full administrative workstation experience for bulk Excel/DOCX/ZIP ingestion, biometric photo QA cropping, and print bundle generation.
- **Android Companion App**: Built for onsite school photo shoots and classroom correction (~75% mobile parity with Desktop: field data entry, camera portrait capture bound straight to a student record, and sync queue).
- **Synchronization & API Architecture**: Multi-tenant REST synchronization isolates every organization by `organization_id`, tracking dirty record timestamps and compressed photo uploads so field edits reconcile cleanly back to the agency desktop hub.
""",
            },
            # VidyaFlow Ecosystem, Roadmap Scope & Bundles
            {
                'slug': 'vidyaflow-modules-roadmap-and-school-bundles',
                'title': 'VidyaFlow — 30-Module Roadmap, Architecture & School Onboarding Guide',
                'summary': 'Technical stack (Django, React/TS, PostgreSQL, REST + AI roadmap), implemented vs planned module inventory (~30 modules, 180+ submodules, 1,000+ documented features), student capacity pricing, and school onboarding steps.',
                'collection_slug': 'products',
                'record_type': 'product_overview',
                'product_slug': 'vidyaflow',
                'status': 'published',
                'is_verified': True,
                'tags': ['vidyaflow', 'roadmap', 'modules', 'onboarding', 'school', 'ai', 'django', 'postgresql'],
                'metadata': {
                    'fact_status': 'confirmed',
                    'source': 'VidyaFlow Architecture & Roadmap Specification',
                },
                'content': """# VidyaFlow — Architecture, Modules & School Onboarding

## 1. Architecture & Technology Stack
- **Backend**: Django + Django REST Framework (REST APIs, role-based access control, automated fee/attendance/exam workflows).
- **Frontend**: React + TypeScript modern web portal for Principal, Clerk, Faculty, and Parent/Student interfaces.
- **Database**: PostgreSQL relational storage for multi-term academic ledgers, fee transactions, and student records.
- **AI & LLM Layer**: Designed with an AI-first roadmap architecture (AI capabilities vary by release status below).

## 2. Implemented Capabilities vs Planned Roadmap (Accuracy Distinction)
VidyaFlow's full enterprise specification spans **approximately 30 modules**, **180+ submodules**, and **1,000+ documented/planned features**. **Always distinguish live features from planned roadmap items:**

### Currently Available / Implemented Core Modules
- **Admissions & Student Information System (SIS)**: Student profiles, guardian directory, admission/roll allocation, category & document records.
- **Fee Management & Counter POS**: Installment schedules, Tuition/Transport/Lab heads, instant POS receipts with QR verification codes, and pending dues alerts.
- **Daily Attendance & Parent SMS Queue**: Mobile/web class roll call and absence notification dispatch (requires active external SMS gateway credits).
- **Examination & CBSE/State Board Marksheets**: Periodic assessment marks entry, weighted grading computation, and batch report-card PDF export.
- **Timetable & Staff RBAC**: Teacher workload/slot assignment and Principal / Clerk / Faculty permission isolation.

### Planned / Under-Development Modules (Roadmap — Do Not Claim Live Unless Verified)
- **AI Teacher Assistant & Automated Lesson Planner** *(Planned / Under Development)*.
- **AI Predictive Student Dropout & Fee Default Risk Analytics** *(Under Development — Enterprise staged rollout)*.
- **Hardware RFID / Biometric Gate Attendance Sync** *(Planned roadmap)*.
- **Expanded Transport GPS Live Tracking & Hostel/Library Submodules** *(Planned across full 180+ submodule roadmap)*.

## 3. How to Onboard a New School
1. **Plan Selection & Capacity Verification**: Match student strength to **Starter (₹3,999/yr)**, **Professional (₹6,999/yr)**, or **Enterprise (₹9,999/campus/yr)**; confirm add-ons (SMS gateway credits, optional School Website Bundle, extra student capacity terms).
2. **Institution Setup & Migration**: Provision school tenant, configure academic year/classes/sections, and import existing student rosters from Excel/CSV.
3. **Fee & Exam Template Configuration**: Define fee heads, due dates, receipt header logo, and Board report card format.
4. **Staff Training & Go-Live**: Train school clerks and teachers (typically 1-day guided onboarding) and link public website enquiry/portal URLs if bundled with KDR Web Services.
""",
            },
            # EazeFlow & Web Services Complete Ecosystem Guide
            {
                'slug': 'eazeflow-and-web-services-bundles-guide',
                'title': 'EazeFlow & KDR Web Services — Offline Utilities, School/Print Websites & Bundle Offers',
                'summary': 'Details EazeFlow passport/compression/conversion tools, Windows offline capability, eligible bundle discounts, and KDR Web Services for schools, printing shops, and CSC centers.',
                'collection_slug': 'products',
                'record_type': 'product_overview',
                'product_slug': 'eazeflow',
                'status': 'published',
                'is_verified': True,
                'tags': ['eazeflow', 'web_services', 'offline', 'windows', 'csc', 'school website', 'bundle'],
                'metadata': {
                    'fact_status': 'confirmed',
                    'source': 'EazeFlow & Web Services Commercial Guide',
                },
                'content': """# EazeFlow Toolkit & KDR Web Services

## 1. EazeFlow — 100-Utility Productivity Suite
EazeFlow gives photo studios, CSC (Common Service Centre) operators, printing shops, and school clerks a clean, ad-free toolkit instead of slow third-party websites:
- **Image & Passport Photo Studio**: Instant passport-size photo sheet generation, aspect-ratio cropping, background cleanup helpers, and dimension resizing.
- **Target-KB Image & PDF Compressor**: Compress photos, signatures, and scanned PDFs cleanly to exact government portal KB limits (20KB, 50KB, 100KB, 200KB).
- **Format Conversion & Document Tools**: JPG/PNG/WebP/PDF conversions, PDF merge/split/reorder, watermark/stamp helpers.
- **Windows Desktop Offline App**: Included in **Professional (₹99, 75 utilities)** and **Premium (₹149, 100 utilities)** so CSC desks and print shops work smoothly even when internet drops. **Starter (₹49)** provides 30 utilities via Web browser only.
- **Promotional & Eligible Bundle Offers**: Eligible partner customers (such as active CardFlow, PrintFlow, or VidyaFlow bundle accounts under approved promotional terms) may qualify for **free-first-year or discounted EazeFlow add-on arrangements** — verify active eligibility terms in KDR Sales before confirming in a quote.

## 2. KDR Web Services (Websites, Maintenance & School Bundles)
- **School & Educational Institution Websites**: Mobile-responsive sites featuring principal message, admission enquiry capture (synced directly into CRM/Mail), notices, gallery, and direct login links to **VidyaFlow**.
- **Printing Shop & CSC Center Websites**: Clean local business showcase sites highlighting ID card printing, PVC cards, document utilities, WhatsApp quote CTAs, and service pricing.
- **Website + VidyaFlow School Bundle**: Combines a custom institutional website with VidyaFlow campus management so schools launch a unified online + internal ERP presence together.
- **Website Maintenance & Hosting**: Managed SSL certificates, Cloudflare DNS/WAF hardening, automated database/media backups, uptime monitoring, and scheduled content updates delivered via **Milestone Quotation** (full source code ownership, zero vendor seat lock-in).
""",
            },
        ]

        for art in articles_data:
            col = collections_map.get(art['collection_slug'])
            article, created = KMArticle.objects.update_or_create(
                slug=art['slug'],
                defaults={
                    'title': art['title'],
                    'summary': art['summary'],
                    'collection': col,
                    'record_type': art['record_type'],
                    'product_slug': art['product_slug'],
                    'status': art['status'],
                    'approval_status': 'published' if art['status'] == 'published' else 'draft',
                    'visibility': 'company_wide',
                    'is_verified': art['is_verified'],
                    'is_pinned': art.get('is_pinned', False),
                    'verified_at': timezone.now() if art['is_verified'] else None,
                    'verified_by': admin_user if art['is_verified'] else None,
                    'last_reviewed_at': timezone.now(),
                    'next_review_at': timezone.now() + timezone.timedelta(days=90),
                    'owner': admin_user,
                    'author': admin_user,
                    'tags': art['tags'],
                    'draft_content': art['content'].strip(),
                    'published_content': art['content'].strip(),
                    'metadata': art.get('metadata', {}),
                },
            )
            article.update_word_count()
            article.save()

            # Ensure revision v1 exists
            KMRevision.objects.get_or_create(
                article=article,
                version=1,
                defaults={
                    'title': article.title,
                    'summary': article.summary,
                    'content': article.published_content,
                    'metadata': article.metadata,
                    'created_by': admin_user,
                    'change_summary': 'Verified production knowledge baseline',
                },
            )

        # 3. Create semantic relationship between CardFlow Spec and Architecture Overview
        cardflow_spec = KMArticle.objects.filter(slug='cardflow-system-specification').first()
        arch_spec = KMArticle.objects.filter(slug='system-architecture-overview').first()
        infra_spec = KMArticle.objects.filter(slug='infrastructure-vps-topology').first()

        if cardflow_spec and arch_spec:
            KMRelationship.objects.get_or_create(
                source_article=cardflow_spec,
                target_article=arch_spec,
                relationship_type='implements',
                defaults={'notes': 'CardFlow backend conforms to monorepo system architecture.'},
            )
        if arch_spec and infra_spec:
            KMRelationship.objects.get_or_create(
                source_article=arch_spec,
                target_article=infra_spec,
                relationship_type='deployed_by',
                defaults={'notes': 'Platform runs on Ubuntu VPS topology.'},
            )

        from django.core.management import call_command
        call_command('seed_marketing_km', stdout=self.stdout)

        from apps.km.rag_engine import rebuild_km_index
        idx_res = rebuild_km_index()

        self.stdout.write(
            self.style.SUCCESS(
                f'Successfully seeded {len(collections_data)} collections, {len(articles_data)} core articles, '
                f'and indexed {idx_res["chunks_indexed"]} searchable RAG knowledge chunks!'
            )
        )
