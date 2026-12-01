# Docker Architecture Guide (KDR Admin + Backend API)

| Service | Context | Ports | Healthcheck | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `backend` | `./backend` | `8000` | `GET /api/v1/health/` | Shared Django + DRF API & Media Server |
| `kdr-admin` | `.` | `5189:80` | `GET /healthz` | Admin control plane (`admin.kdrsoftwares.in`) with `noindex` headers |
| `db` *(profile: `postgres`)* | `postgres:16-alpine` | `5432` | `pg_isready` | Optional PostgreSQL service |

```bash
docker compose up --build -d
# Or with PostgreSQL:
docker compose --profile postgres up --build -d
```
