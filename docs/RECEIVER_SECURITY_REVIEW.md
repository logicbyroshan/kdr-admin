# KDR Production Deployment Receiver — Security Remediation Review

## Scope

Security audit, remediation, and regression verification across the complete KDR Softwares production deployment pipeline:

1. `deploy/server/install-receiver.sh`
2. `deploy/server/sudoers-kdr-deploy`
3. `deploy/server/validate-release.sh`
4. `deploy/server/deploy-release.sh`
5. `deploy/server/fd_copy_release.py` (installed as `/usr/local/sbin/kdr-fd-copy`)
6. `deploy/server/rollback-release.sh`
7. `deploy/ci/setup-vps-ssh.sh` (shared pinned ED25519 SSH verification for `deploy-connection-test.yml` and `production-deploy.yml`)
8. `.github/workflows/ci.yml`, `.github/workflows/deploy-connection-test.yml`, and `.github/workflows/production-deploy.yml`

Regression and native verification suites:
- `deploy/tests/test_receiver_security.sh` (syntax, ShellCheck, installer, wildcard-free sudoers, archive attack matrix, `SUDO_*` override blocks, Gunicorn config preservation, 6-stage rollback fault injection, explicit rollback failure exit 2, dry-run rollback prerequisite checks, and `setup-vps-ssh.sh` pinned host key tests)
- `deploy/tests/test_receiver_ubuntu_root.sh` (native root Ubuntu 22.04 verification: `visudo -cf`, real unprivileged `sudo -n` allow/deny tests, direct root execution of production `fd_copy_release.py`, concurrent TOCTOU symlink-swap race, cleanup on failure, GNU `tar`, and `systemd-analyze verify`)
- `.github/workflows/ci.yml` (`receiver-ci` job running natively on `ubuntu-22.04` and wired into `ci-gate`)

Production safety boundaries preserved:
- `PRODUCTION_DEPLOY_ENABLED` remains unset/disabled.
- No GitHub secrets modified; no VPS files modified; receiver not yet installed on VPS.
- Backend Gunicorn bind (`127.0.0.1:8015`), `.env`, `.venv`, PostgreSQL, `shared/media`, Nginx, SSL, and fail-closed migrations preserved.

---

## Remediated Vulnerabilities & Hardening Summary

### 1. Race-Resistant Trusted Staging Copy (`fd_copy_release.py`, `deploy-release.sh`, `validate-release.sh`)
- **Shared production helper (`fd_copy_release.py` / `kdr-fd-copy`)**: Executed identically by `deploy-release.sh` and `test_receiver_ubuntu_root.sh`:
  - Validates release ID syntax independently (`^20[0-9]{6}-[0-9a-f]{7,40}$`).
  - Opens `INCOMING_ROOT` and `INCOMING_ROOT/<RELEASE_ID>` strictly with `os.O_RDONLY | os.O_NOFOLLOW | os.O_DIRECTORY` (`dir_fd`).
  - Verifies root UID (`st.st_uid == 0`) on `TRUSTED_ROOT` when running as root.
  - Opens each artifact inside `incoming/<RELEASE_ID>` via `os.open(..., os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=in_stage_fd)` so planted FIFOs or blocking device nodes fail immediately instead of stalling root.
  - Validates `stat.S_ISREG(st.st_mode)`, single hardlink (`st.st_nlink == 1`), and per-file size bounds (`1 MiB` checksums, `2 MiB` manifest, `512 MiB` frontend, `1 GiB` backend) via `os.fstat()`.
  - Creates destination files exclusively via `os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW`, streams from the already-open `src_fd`, applies `os.fchown(dst_fd, 0, 0)` and `os.fchmod(dst_fd, 0o400)` directly on open descriptors, and calls `os.fsync(dst_fd)`.
  - Automatically removes partial `trusted/<RELEASE_ID>` directories on any failure.
- **Descriptor-direct validation (`validate-release.sh`)**: Validates CLI arg count/regex before touching any path, opens files with `O_NOFOLLOW | O_NONBLOCK` + `fstat()` (`S_ISREG`, `st_nlink == 1`, `uid == 0` in trusted staging), hashes directly from open descriptors, and parses manifest JSON and `tarfile` from those same open file objects.

### 2. Zero-Wildcard Sudoers Policy & Migration Override Guard (`sudoers-kdr-deploy`, `deploy-release.sh`)
- Eliminated all `*` and `?` wildcards from `deploy/server/sudoers-kdr-deploy`.
- Enforced `Defaults:kdr-deploy !requiretty`, `env_reset`, `!setenv`, and locked `secure_path`.
- Fixed-length character classes restrict release IDs to `20[0-9]{6}-[0-9a-f]{12}` and `--sha` to `[0-9a-f]{40}` across `Cmnd_Alias KDR_VALIDATE`, `KDR_DEPLOY`, and `KDR_ROLLBACK`.
- `--allow-pending-migrations` is absent from sudoers and immediately exits `1` inside `deploy-release.sh` whenever any of `SUDO_USER`, `SUDO_COMMAND`, `SUDO_UID`, or `SUDO_GID` is set.

### 3. Shared Pinned ED25519 Production SSH Verification (`deploy/ci/setup-vps-ssh.sh`, `production-deploy.yml`, `deploy-connection-test.yml`)
- Unified both workflows onto `deploy/ci/setup-vps-ssh.sh`.
- Enforces `StrictHostKeyChecking=yes`, `UserKnownHostsFile`, `IdentitiesOnly=yes`, `BatchMode=yes`, refuses `root`, validates numeric port (`1..65535`), derives `host` vs `[host]:port`, verifies pinned ED25519 fingerprint `SHA256:0joydAoqWUmRZdqgIqixa/e0jiGCAp18XxOKPdreI7I` and public key `ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIAU8tMuOfK9dX3rU8b1Damkx05swFr0vqdcbE8yCBz7O`, and binds the pinned key to IPv4 / custom port host specs without `ssh-keyscan`.

### 4. Production Gunicorn Preservation & Systemd Pre-Activation Validation (`deploy-release.sh`)
- Inspects actual unit and unmanaged drop-ins via `systemctl cat`, parses `ExecStart` with `shlex`, preserves all production Gunicorn flags (`--workers`, `--worker-class`, `--threads`, `--timeout`, `--graceful-timeout`, `--max-requests`, `--access-logfile`, `--bind`, `-c`/`--config`), rewrites `--chdir` / release / `current` paths cleanly, persists `baseline_execstart`, rejects wrong CLI `--bind` ports or non-Gunicorn units, and runs `systemd-analyze verify --man=no` (failing on non-zero exit or any unit/drop-in diagnostic) prior to `LIVE_MUTATED=1`.

### 5. Installer Safety, Non-Mutating Dry-Run & 6-Stage Rollback Integrity (`install-receiver.sh`, `deploy-release.sh`, `rollback-release.sh`)
- `install-receiver.sh` validates source files, required production paths, and `visudo -cf` **before** installing binaries or directories, preventing partial installs, and validates `visudo -cf` again post-install.
- `--dry-run` / `--preflight` verifies rollback prerequisites (`kdr-rollback-release` executable, valid `backend/current` & `frontend/dist` symlinks, unused `backup-<RELEASE_ID>`), extracts both backend and frontend tarballs into ephemeral `0700` temp workspaces, runs `.venv` imports, `manage.py check --deploy`, fail-closed `migrate --check`, and `systemd-analyze verify` with zero production mutations.
- Verified automatic rollback restores `backend/current`, `frontend/dist`, and `release.conf` (removing `release.conf` when `dropin_existed=0`) across failures in drop-in installation, `daemon-reload`, `restart`, backend health check, frontend symlink switch, and public HTTPS smoke checks. `rollback-release.sh` exits `2` explicitly if restored service health fails and preserves backup directories untouched.

---

## Native Ubuntu 22.04 Root-Level Verification Procedure

Run on an Ubuntu 22.04 host without touching live `/projects/apps/kdr` or `/etc/sudoers.d/kdr-deploy`:
```bash
for f in deploy/server/*.sh deploy/ci/*.sh; do bash -n "$f" && shellcheck -S warning "$f"; done
sudo visudo -cf deploy/server/sudoers-kdr-deploy
sudo bash deploy/tests/test_receiver_ubuntu_root.sh
bash deploy/tests/test_receiver_security.sh
```
See `docs/CI_CD_SETUP.md` and `docs/PRODUCTION_DEPLOYMENT.md` for manual root VPS installation, SSH test, dry-run, controlled first deployment, and post-approval gate enablement commands.
