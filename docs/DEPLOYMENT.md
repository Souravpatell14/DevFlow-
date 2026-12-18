# DevFlow — Production Deployment & Operations Guide

## 1. Ubuntu VPS Baseline

- **Minimum**: 2 vCPU, 2 GB RAM (4 GB recommended), 20 GB SSD
- **Firewall (UFW)**: allow `22/tcp`, `80/tcp`, `443/tcp`; keep Express (`127.0.0.1:4000`) and frontend Nginx (`127.0.0.1:8080`) bound to loopback only.
- **Required Production `.env` Secrets (Root `.env` loaded by `docker-compose.yml`)**:
  - `JWT_SECRET` (required in `NODE_ENV=production`, >= 32 characters; recommended 64 hex chars)
  - `ENCRYPTION_KEY` (required in `NODE_ENV=production`, >= 32 characters; recommended 64 hex chars)
  - `APP_ORIGIN` (e.g., `https://your-domain.com`, or `http://localhost:8080` for local Docker Compose testing)
- **Optional Environment Variables (defaults applied if omitted)**:
  - `ALLOW_PUBLIC_SIGNUP` (`true` by default; `false` recommended once team accounts exist so invite links onboard users)
  - `JWT_EXPIRES_IN_SECONDS` (default `604800` = 7 days)
  - `GEMINI_API_KEY` (optional; AI endpoints gracefully return `503 AI_NOT_CONFIGURED` when unset)
  - `GEMINI_MODEL` (default `gemini-3.8-flash`)
  - `AI_DAILY_USER_QUOTA` (default `50`)

## 2. Docker Deployment (GHCR Prebuilt Images)

Because PGlite requires single-process ownership, deployments stop the previous backend container cleanly (`SIGTERM` + `stop_grace_period: 30s`) before starting the updated container:

```bash
docker compose pull
docker compose down --timeout 30
docker compose up -d
curl -fsS http://127.0.0.1:4000/api/v1/health
```

## 3. Host Nginx + HTTPS (Certbot)

1. Copy `deploy/nginx.vps.conf` to `/etc/nginx/sites-available/devflow` and replace `devflow.example.com`.
2. Symlink to `/etc/nginx/sites-enabled/devflow` and run `sudo certbot --nginx -d devflow.example.com`.
3. Note `proxy_buffering off;` and `proxy_read_timeout 180s;` on `/api/v1/ai/chat` and `/api/v1/events/stream` for zero-delay SSE streaming.

## 4. Safe PGlite Backups & Rollback

Never copy `backend/data/pglite` or Docker `pglite_data` while writes are occurring. Schedule `deploy/backup-pglite.sh` via cron (daily off-peak):

```bash
sudo crontab -e
# Run daily at 03:15 UTC with 7-day retention
15 3 * * * /opt/devflow/deploy/backup-pglite.sh /opt/devflow /var/backups/devflow 7 >> /var/log/devflow-backup.log 2>&1
```

To restore or roll back:
1. Run `docker compose down --timeout 30`.
2. Restore the chosen `pglite-YYYYMMDD-HHMMSS.tar.gz` into the `pglite_data` volume (and pin previous working image tags in `BUILDFLOW_BACKEND_IMAGE` / `BUILDFLOW_FRONTEND_IMAGE`).
3. Run `docker compose up -d` and verify `GET /api/v1/health`.
