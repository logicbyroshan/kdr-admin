# KDR Softwares — Production Rollback Guide

## 1. Automatic Rollback (Built Into `kdr-deploy-release`)

Every live deployment captures and locks (`0400`) an immutable baseline snapshot in `/var/lib/kdr-deploy/backup-<RELEASE_ID>/` **before** touching live state:
- `prev_backend` — exact previous backend release target directory
- `prev_frontend` — exact previous frontend release target directory
- `dropin_existed` & `release.conf.bak` — prior `/etc/systemd/system/kdr-backend.service.d/release.conf` state

If any failure occurs across live activation (systemd drop-in installation, `systemctl daemon-reload`, `systemctl restart`, port `8015` `/api/v1/health/` check, `/api/v1/products/` check, frontend `dist` symlink switch, or public HTTPS smoke checks):
1. `deploy-release.sh`'s `EXIT` trap automatically invokes `/usr/local/sbin/kdr-rollback-release <RELEASE_ID>`.
2. Restores previous `release.conf` atomically (or removes `release.conf` if `dropin_existed=0`).
3. Atomically switches `/projects/apps/kdr/backend/current` and `/projects/apps/kdr/frontend/dist` back to previous targets.
4. Runs `systemctl daemon-reload` and `systemctl restart kdr-backend.service` (never swallowing errors).
5. Polls `http://127.0.0.1:8015/api/v1/health/` (up to 15 attempts); if recovery fails, exits `2` explicitly (never silently reporting success).
6. Preserves `/var/lib/kdr-deploy/backup-<RELEASE_ID>/` and all prior release directories untouched.

---

## 2. Manual Emergency Rollback

### Option A — Roll Back Specific Deployment Snapshot (Preferred)
Restore the exact baseline captured for `<RELEASE_ID>`:
```bash
sudo /usr/local/sbin/kdr-rollback-release <RELEASE_ID>
```
Example:
```bash
sudo /usr/local/sbin/kdr-rollback-release 20261120-7b3370bab20f
```

### Option B — Roll Back to Any Older Known-Good Release Directory
1. List preserved release directories:
   ```bash
   ls -lt /projects/apps/kdr/backend/releases
   ls -lt /projects/apps/kdr/frontend/releases
   ```
2. Inspect your preserved production Gunicorn `ExecStart` command (do **not** hardcode guessed worker/timeout flags):
   ```bash
   sudo systemctl cat kdr-backend.service
   sudo cat /var/lib/kdr-deploy/baseline_execstart 2>/dev/null || true
   ```
3. Switch symlinks atomically and update `/etc/systemd/system/kdr-backend.service.d/release.conf` with your verified Gunicorn `ExecStart` pointing to `/projects/apps/kdr/backend/releases/<GOOD_RELEASE_ID>`, validate with `systemd-analyze verify`, then reload and restart:
   ```bash
   GOOD_ID="<GOOD_RELEASE_ID>"
   ln -sfn "/projects/apps/kdr/backend/releases/${GOOD_ID}" /projects/apps/kdr/backend/current.rollback
   mv -Tf /projects/apps/kdr/backend/current.rollback /projects/apps/kdr/backend/current
   ln -sfn "/projects/apps/kdr/frontend/releases/${GOOD_ID}" /projects/apps/kdr/frontend/dist.rollback
   mv -Tf /projects/apps/kdr/frontend/dist.rollback /projects/apps/kdr/frontend/dist

   # Edit /etc/systemd/system/kdr-backend.service.d/release.conf preserving all original Gunicorn flags
   sudo systemd-analyze verify --man=no /etc/systemd/system/kdr-backend.service
   sudo systemctl daemon-reload
   sudo systemctl restart kdr-backend.service
   ```

---

## 3. Post-Rollback Verification Checklist

```bash
# 1. Confirm systemd active & WorkingDirectory points to previous release
sudo systemctl status kdr-backend.service --no-pager -l
sudo systemctl show kdr-backend.service -p WorkingDirectory -p ExecStart

# 2. Confirm symlinks
readlink -f /projects/apps/kdr/backend/current
readlink -f /projects/apps/kdr/frontend/dist

# 3. Verify local backend health & public website
curl -fsS http://127.0.0.1:8015/api/v1/health/
curl -I https://kdrsoftwares.in/
curl -I https://kdrsoftwares.in/sitemap.xml
```
