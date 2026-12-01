# Deployment Architecture & VPS Scripts (`KDR Admin` + `backend/`)

1. **Automated CI/CD & VPS Receiver** ([`../../deploy/`](../../deploy/)):
   - [`../../deploy/server/validate-release.sh`](../../deploy/server/validate-release.sh), [`../../deploy/server/deploy-release.sh`](../../deploy/server/deploy-release.sh), and [`../../deploy/server/sudoers-kdr-deploy`](../../deploy/server/sudoers-kdr-deploy) enforce checksum, atomic symlink release, and rollback safety on Ubuntu VPS.
   - [`../../deploy/tests/test_receiver_security.sh`](../../deploy/tests/test_receiver_security.sh) validates all 104 security invariants in CI.
2. **Nginx Virtual Host (`admin.kdrsoftwares.in`)**:
   - Reference config: [`../nginx/kdr-admin.conf`](../nginx/kdr-admin.conf) (serves `dist/` + proxies `/api/` and `/media/` to `127.0.0.1:8000`, with legacy `panel.kdrsoftwares.in` compatibility).

See [`../../documentation/DEPLOYMENT.md`](../../documentation/DEPLOYMENT.md) and [`../../documentation/MIGRATION_CHECKLIST.md`](../../documentation/MIGRATION_CHECKLIST.md) for full runbooks.
