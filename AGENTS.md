# KDR Admin & Backend API (`admin.kdrsoftwares.in`) — Engineering Constitution (GRAVITAS Default Standard)

> Every AI coding agent operating in this repository MUST treat **GRAVITAS** as the permanent, unconditional engineering operating standard across all conversations, domains, and tasks—never as an optional workflow.

Canonical GRAVITAS procedures live in `.agents/skills/gravitas/SKILL.md`, complemented by:
- `.agents/skills/gravitas-highstakes/SKILL.md` (migrations, deletions, auth/RBAC, secrets, `deploy/`, `.github/`)
- `.agents/skills/gravitas-python/SKILL.md` (`backend/` Django/DRF checks & tests)
- `.agents/skills/gravitas-typescript/SKILL.md` (Admin TypeScript/React/Vite checks)

---

## Applicability (Unconditional)

This constitution governs **every** task in `KDR Admin`:
admin control-plane UI (`src/`, `scripts/`, `public/`), Django/DRF backend API & database (`backend/`), infrastructure/Docker/Nginx (`Dockerfile`, `docker-compose.yml`, `infrastructure/`), and VPS release automation (`deploy/`, `.github/`).

---

## Mandatory Engineering Invariants

1. **Reconnaissance Before Modification (Ground First)**
   - Inspect target files, callers, serializers, models, and tests before editing.
2. **Proportional Planning Before Execution**
   - Scale planning proportionally (`gravitas decide --signals '{...}'`) and engage `gravitas-highstakes` for schema migrations, auth/RBAC, `deploy/`, or CI changes.
3. **Controlled Scoped Implementation**
   - Preserve backward-compatible `/api/v1/` contracts consumed by the separate `KDR Landing` project (`https://kdrsoftwares.in`).
4. **Fresh Verification Before Completion**
   - Required stack validators (aligned with `.github/workflows/ci.yml`):
     - **Backend (`backend/`)**:
       - `.\venv\Scripts\python.exe -m compileall -q apps kdr_backend`
       - `.\venv\Scripts\python.exe manage.py check`
       - `.\venv\Scripts\python.exe manage.py makemigrations --check --dry-run`
       - `.\venv\Scripts\python.exe manage.py test -v 2`
     - **Admin Frontend (root `.`)**:
       - `npm run lint` (`oxlint`)
       - `npm run build` (`tsc -b && vite build`)
       - `npm run test` (`node scripts/verify-admin.mjs`)
     - **Deploy/Security (`deploy/`)**:
       - `bash deploy/tests/test_receiver_security.sh`
5. **Security & High-Stakes Guardrails**
   - Never expose/commit `backend/.env`, `.env`, `*.pem`, `*.key`, `*.sqlite3`, or `.gravitas/`.
   - Never weaken `deploy/server/sudoers-kdr-deploy`, `validate-release.sh`, or `deploy-release.sh`.
