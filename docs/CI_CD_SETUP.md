# KDR Softwares — GitHub Actions CI/CD Setup & VPS Onboarding Guide

This guide covers the controlled setup required to connect GitHub Actions (`logicbyroshan/kdr-softwares`, branch `main`) securely to the KDR Softwares Ubuntu 22.04 production VPS (`iamroshandamor.tphost.in` / `144.79.166.17`).

> **Security Rule:** Never paste private SSH keys into chat, public logs, or Git commits. Never copy receiver setup files into `/projects/apps/kdr/backend/current`. Keep `PRODUCTION_DEPLOY_ENABLED` unset/false until VPS installation, SSH test, and dry-run are all verified.

---

## 1. Architecture Overview

1. **Continuous Integration (`.github/workflows/ci.yml`):**
   - Runs automatically on pushes and pull requests targeting `main` and `dev`.
   - Jobs wired into the mandatory **`CI Quality Gate` (`ci-gate`)**:
     - `backend-ci`: Python `3.10`, `compileall`, Django `check`, `check --deploy`, `makemigrations --check --dry-run`, full test suite.
     - `frontend-ci`: Node `20`, `npm ci`, `npm run lint`, `npm run build`, prerendered SEO/canonical checks.
     - `admin-ci`: Node `20`, `npm ci`, `npm run lint`, `npm run build` (CI verification only).
     - `receiver-ci`: Native Ubuntu 22.04 `bash -n`, `shellcheck`, `test_receiver_security.sh`, root-level `test_receiver_ubuntu_root.sh` (`visudo`, `sudo -n`, shared `fd_copy_release.py`, GNU `tar`, `systemd-analyze verify`), and real repository backend packaging validation.
2. **Production Deployment (`.github/workflows/production-deploy.yml`):**
   - Triggers via `workflow_run` **only** after `CI` passes cleanly on a push to `main`, or via `workflow_dispatch` strictly on `main`.
   - Never deploys from `dev`, feature branches, pull requests, or failed CI runs.
   - Uses concurrency group `production-vps-deploy` (`cancel-in-progress: false`).
   - Uses shared `deploy/ci/setup-vps-ssh.sh` (identical to `deploy-connection-test.yml`) enforcing pinned ED25519 host key verification (`StrictHostKeyChecking=yes`, `IdentitiesOnly=yes`, `BatchMode=yes`, IPv4 + custom port support).
   - Packages immutable tarballs, writes `SHA256SUMS` + manifest, runs `validate-release.sh` locally before upload, transfers to `/var/lib/kdr-deploy/incoming/<RELEASE_ID>/`, invokes root-owned `/usr/local/sbin/kdr-deploy-release`, and rolls back automatically on failure.

---

## 2. Required GitHub Repository Secrets & Gate Variable

Configured under **Settings → Secrets and variables → Actions**:

| Secret Name | Expected Value | Notes |
| :--- | :--- | :--- |
| `KDR_DEPLOY_HOST` | `144.79.166.17` (or `iamroshandamor.tphost.in`) | Both IPv4 and hostname targets are supported via `deploy/ci/setup-vps-ssh.sh`. |
| `KDR_DEPLOY_USER` | `kdr-deploy` | Dedicated low-privilege deployment account (`root` is refused). |
| `KDR_DEPLOY_PORT` | `22` | Production SSH port (`[host]:port` automatically derived for non-22 ports). |
| `KDR_DEPLOY_SSH_KEY` | Private key for `kdr-deploy` | Never print or commit. |
| `KDR_DEPLOY_KNOWN_HOSTS` | `144.79.166.17 ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIAU8tMuOfK9dX3rU8b1Damkx05swFr0vqdcbE8yCBz7O` | Must match pinned fingerprint `SHA256:0joydAoqWUmRZdqgIqixa/e0jiGCAp18XxOKPdreI7I`. |

**Repository Variable (Actions → Variables):**

| Variable Name | Value | Purpose |
| :--- | :--- | :--- |
| `PRODUCTION_DEPLOY_ENABLED` | unset / `false` initially; set to `true` only after approval | Gates automatic push-to-`main` production deployments. |

---

## 3. Verifying the VPS SSH Host Key

On the VPS as `root`:
```bash
ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub
```
Expected fingerprint:
```text
256 SHA256:0joydAoqWUmRZdqgIqixa/e0jiGCAp18XxOKPdreI7I ... (ED25519)
```
Pinned host key entry for IPv4 `144.79.166.17`:
```text
144.79.166.17 ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIAU8tMuOfK9dX3rU8b1Damkx05swFr0vqdcbE8yCBz7O
```
`deploy/ci/setup-vps-ssh.sh` verifies both the pinned public key and fingerprint before binding the target host spec (no unverified `ssh-keyscan`).

---

## 4. Installing the Root-Owned Deployment Receiver on the VPS

Transfer **only** `deploy/server/` into a temporary root-owned directory such as `/tmp/kdr-receiver-setup/` (never into `/projects/apps/kdr/backend/current`):

```bash
# On the VPS as root:
mkdir -p /tmp/kdr-receiver-setup
chmod 700 /tmp/kdr-receiver-setup
# (Copy deploy/server/* from verified git checkout into /tmp/kdr-receiver-setup/)
sudo bash /tmp/kdr-receiver-setup/install-receiver.sh
rm -rf /tmp/kdr-receiver-setup
```

What `install-receiver.sh` does safely:
1. Pre-validates required production paths (`/projects/apps/kdr`, `.venv`, `.env`, `shared/media`) and runs `visudo -cf` **before** installing anything (prevents partial installations).
2. Verifies user `kdr-deploy` and enforces `0700` on `.ssh` and `0600` on `authorized_keys` (refusing symlinks).
3. Creates `/var/lib/kdr-deploy/incoming` (`kdr-deploy:kdr-deploy`, `0750`) and `/var/lib/kdr-deploy/trusted` (`root:root`, `0700`).
4. Installs root-owned (`root:root`, `0750`) receiver entrypoints into `/usr/local/sbin/`:
   - `/usr/local/sbin/kdr-validate-release`
   - `/usr/local/sbin/kdr-deploy-release`
   - `/usr/local/sbin/kdr-rollback-release`
   - `/usr/local/sbin/kdr-fd-copy`
5. Installs `/etc/sudoers.d/kdr-deploy` (`root:root`, `0440`) atomically and re-validates with `visudo -cf`.
6. Leaves `.env`, `.venv`, PostgreSQL, `shared/media`, Nginx, SSL, existing releases, and `kdr-backend.service` completely untouched.

---

## 5. Verification, Dry-Run, First Deployment & Gate Activation

### Step A — Verify SSH & Least-Privilege Sudo
Run `VPS SSH Connection Test` (`deploy-connection-test.yml`):
```bash
gh workflow run deploy-connection-test.yml --ref main
```
Confirm:
- Connects as `kdr-deploy` using pinned ED25519 host key verification.
- `/usr/local/sbin/kdr-*` binaries are installed (`0750`, `root:root`).
- `sudo -n -l` shows only fixed-length `KDR_VALIDATE`, `KDR_DEPLOY`, and `KDR_ROLLBACK` rules (zero `*`/`?` wildcards).
- Arbitrary sudo (`sudo -n id`) is denied.

### Step B — Run Safe Read-Only Dry-Run (Gate Still Disabled)
```bash
gh workflow run production-deploy.yml --ref main -f dry_run=true
```
Confirms SSH transfer, FD-based trusted copy, SHA-256 checksums, manifest, tar safety, venv dependencies, Django `check --deploy`, fail-closed `migrate --check`, Gunicorn/systemd `systemd-analyze verify`, and rollback prerequisites pass with **zero live mutations**.

### Step C — Controlled First Live Deployment
After backing up PostgreSQL and confirming dry-run passes cleanly:
```bash
gh workflow run production-deploy.yml --ref main \
  -f dry_run=false \
  -f confirm_live_deploy=DEPLOY-PRODUCTION
```
This runs a single deliberate live deployment while automatic push-to-`main` deploys remain paused.

### Step D — Enable Automatic Push-to-`main` Deployment (After Explicit Approval)
```bash
gh variable set PRODUCTION_DEPLOY_ENABLED --body "true"
```
Every subsequent CI-verified push to `main` will automatically deploy to production with automatic rollback on any health/smoke failure.
