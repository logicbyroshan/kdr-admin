# KDR Softwares — Production Deployment Reference

This document describes the production server topology, immutable release layout, dry-run guarantees, controlled first deployment checklist, safe database migration policy, and post-deployment smoke verification for `https://kdrsoftwares.in/`.

---

## 1. Production Infrastructure Map (`iamroshandamor.tphost.in` / `144.79.166.17`)

| Component | Verified Production Path / Configuration | Notes |
| :--- | :--- | :--- |
| **OS & Runtime** | Ubuntu 22.04 LTS · Python `3.10` · Node `20` | Matched in CI (`python-version: '3.10'`, `node-version: '20'`). |
| **Application Base** | `/projects/apps/kdr` | No `git pull` inside live directories. |
| **Backend Releases** | `/projects/apps/kdr/backend/releases/<RELEASE_ID>` | Immutable `YYYYMMDD-<sha12>` release directories. |
| **Backend Symlink** | `/projects/apps/kdr/backend/current` | Atomic symlink (`ln -sfn` + `mv -Tf`). |
| **Preserved Venv** | `/projects/apps/kdr/backend/.venv` | Preserved across deploys; verified before activation. |
| **Preserved Env** | `/projects/apps/kdr/backend/.env` | Regular file, never copied into tarballs; symlinked into each release. |
| **Preserved Media** | `/projects/apps/kdr/backend/shared/media` | Symlinked as `media` inside each backend release. |
| **Systemd Service** | `kdr-backend.service` | Drop-in `/etc/systemd/system/kdr-backend.service.d/release.conf` preserves all original Gunicorn flags while updating `WorkingDirectory` and release paths; verified via `systemd-analyze verify` prior to activation. |
| **Frontend Releases** | `/projects/apps/kdr/frontend/releases/<RELEASE_ID>` | Static Vite + React + prerendered SEO HTML bundle. |
| **Frontend Live Path** | `/projects/apps/kdr/frontend/dist` | Atomic symlink swapped only after backend passes health checks on port `8015`. |
| **Admin Panel (`admin/`)** | Validated in CI (`admin-ci`) only | Excluded from auto-deployment until production admin host path is explicitly configured. |

---

## 2. What Dry-Run (`--dry-run` / `--preflight`) Verifies vs Does Not Verify

### Verified Safely (Zero Production Mutations)
1. **SSH connectivity & pinned ED25519 host key** (`deploy/ci/setup-vps-ssh.sh`).
2. **Receiver installation & `sudoers` policy** (invocation via `sudo -n /usr/local/sbin/kdr-deploy-release ... --dry-run`).
3. **Artifact transfer & race-resistant FD copy** (`kdr-fd-copy`: `O_NOFOLLOW | O_DIRECTORY | O_NONBLOCK`, `fstat()` regular-file & single-hardlink checks, size limits, root-owned `0700`/`0400` snapshot).
4. **Checksums, release manifest & tar archive safety** (`kdr-validate-release`: strict 3-file `SHA256SUMS`, `branch == main`, commit SHA match, blocking traversal, absolute paths, links, FIFOs, devices, suid/sgid, duplicates, `.env`/SQLite/caches/`.git`, mandatory backend & frontend files).
5. **GNU `tar` extraction of both backend and frontend archives** into an ephemeral `0700` temp workspace (`mktemp -d`, removed on `EXIT`).
6. **Preserved `.venv` Python imports & production `.env` load**.
7. **Django deployment checks (`manage.py check --deploy --fail-level ERROR`)**.
8. **Fail-closed migration check (`manage.py migrate --check`)**.
9. **Existing Gunicorn/systemd unit inspection & `systemd-analyze verify --man=no`** on the candidate drop-in.
10. **Rollback prerequisites**: verifies `kdr-rollback-release` is executable, existing `backend/current` and `frontend/dist` symlinks resolve to valid directories, target release directories do not already exist, and `backup-<RELEASE_ID>` does not already exist.

### Not Executed During Dry-Run (By Design)
- Does **not** write into `/projects/apps/kdr/backend/releases/`, `/projects/apps/kdr/frontend/releases/`, `/etc/systemd/system/kdr-backend.service.d/`, or `/var/lib/kdr-deploy/backup-*`.
- Does **not** run `collectstatic` into live release paths, switch `backend/current` or `frontend/dist`, reload systemd, or restart `kdr-backend.service`.
- Does **not** test live Gunicorn startup under the new code or live Nginx HTTPS responses against the new frontend bundle (those run during real activation with automatic rollback armed).
- Does **not** run database migrations or modify PostgreSQL data.

---

## 3. Controlled First Real Deployment Procedure

Before activating the first real release via CI/CD:
1. **Confirm a valid previous release exists**:
   ```bash
   readlink -f /projects/apps/kdr/backend/current
   readlink -f /projects/apps/kdr/frontend/dist
   ```
2. **Confirm current production service and website are healthy**:
   ```bash
   sudo systemctl is-active kdr-backend.service
   curl -fsS http://127.0.0.1:8015/api/v1/health/
   curl -fsSI https://kdrsoftwares.in/
   ```
3. **Create and verify a PostgreSQL backup on the VPS**:
   ```bash
   sudo mkdir -p /var/backups/kdr
   sudo -u postgres pg_dump -Fc kdr_production_db > "/var/backups/kdr/kdr_db_$(date -u +%Y%m%d_%H%M%S).dump"
   ls -lh /var/backups/kdr/
   ```
4. **Confirm dry-run succeeded cleanly** (`gh workflow run production-deploy.yml --ref main -f dry_run=true`) with zero unreviewed pending migrations.
5. **Run controlled first live deployment** (while `PRODUCTION_DEPLOY_ENABLED` stays off):
   ```bash
   gh workflow run production-deploy.yml --ref main \
     -f dry_run=false \
     -f confirm_live_deploy=DEPLOY-PRODUCTION
   ```
6. **Confirm post-deploy state**:
   - GitHub Actions summary reports `Production Deployment Succeeded`.
   - Previous release directories under `backend/releases/` and `frontend/releases/` and `/var/lib/kdr-deploy/backup-<RELEASE_ID>/` are preserved untouched (do not auto-prune during initial rollout).
   - If any activation or smoke step fails, `kdr-rollback-release` automatically restores previous symlinks and systemd drop-in and verifies port `8015` recovery.

---

## 4. Safe Database Migration Procedure

Automated CI/CD **refuses to activate a release (`exit 3`) if unapplied Django migrations exist** (`python manage.py migrate --check` fails). `--allow-pending-migrations` is blocked by both `sudoers` and script-level `SUDO_USER`/`SUDO_COMMAND`/`SUDO_UID`/`SUDO_GID` checks.

When a release introduces new migrations:
1. Review SQL (`python manage.py sqlmigrate <app> <migration>`).
2. Back up PostgreSQL cleanly on the VPS (Step 3 above).
3. Apply backward-compatible migrations explicitly as `root` on the VPS:
   ```bash
   cd /projects/apps/kdr/backend/current
   set -a && source /projects/apps/kdr/backend/.env && set +a
   /projects/apps/kdr/backend/.venv/bin/python manage.py showmigrations
   /projects/apps/kdr/backend/.venv/bin/python manage.py migrate --noinput
   ```
4. Re-run the `Production Deploy` workflow — `migrate --check` passes cleanly and activates the release.
