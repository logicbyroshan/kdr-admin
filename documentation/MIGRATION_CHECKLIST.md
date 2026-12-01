# KDR Admin + Backend Cutover Checklist

- [x] Separate standalone Git repository initialized (`origin = https://github.com/logicbyroshan/kdr-admin.git`)
- [x] Shared Django `backend/` (`apps/`, `kdr_backend/`, `venv/`, `Dockerfile`) and `deploy/` consolidated inside `KDR Admin/`
- [x] `admin.kdrsoftwares.in` enabled alongside backwards-compatible `panel.kdrsoftwares.in` in Django `ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, and Nginx
- [x] `KDR Admin/scripts/verify-admin.mjs` validates `dist/` artifacts, `noindex` meta tag, and zero coupling to `KDR Landing`
- [ ] Configure DNS `admin.kdrsoftwares.in` -> VPS IP and issue Certbot TLS certificate
- [ ] Set `PANEL_PUBLIC_URL=https://admin.kdrsoftwares.in` inside server `backend/.env`
- [ ] Add GitHub Actions repository secrets in `logicbyroshan/kdr-admin` if running VPS SSH workflows
