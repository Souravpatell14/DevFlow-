#!/usr/bin/env bash
set -euo pipefail

# Safe PGlite backup script for DevFlow:
# Never copies a live active PGlite directory; cleanly stops backend first so no writes occur.

DEPLOY_DIR="${1:-/opt/devflow}"
BACKUP_DIR="${2:-/var/backups/devflow}"
RETENTION_DAYS="${3:-7}"
TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
ARCHIVE_PATH="${BACKUP_DIR}/pglite-${TIMESTAMP}.tar.gz"

mkdir -p "${BACKUP_DIR}"
cd "${DEPLOY_DIR}"

echo "[Backup] Stopping backend cleanly so PGlite flushes and releases locks..."
docker compose stop -t 30 backend

VOLUME_NAME="$(docker compose ps -q backend >/dev/null 2>&1 || true; docker volume ls --format '{{.Name}}' | grep '_pglite_data$' | head -n 1)"
if [[ -z "${VOLUME_NAME}" ]]; then
  echo "[Backup] Error: could not locate *_pglite_data Docker volume."
  docker compose start backend
  exit 1
fi

echo "[Backup] Archiving offline PGlite volume ${VOLUME_NAME} to ${ARCHIVE_PATH}..."
docker run --rm -v "${VOLUME_NAME}:/data:ro" -v "${BACKUP_DIR}:/backup" alpine:3.20 \
  tar -czf "/backup/pglite-${TIMESTAMP}.tar.gz" -C /data .

echo "[Backup] Restarting backend..."
docker compose start backend

echo "[Backup] Verifying API health..."
for i in $(seq 1 15); do
  if curl -fsS http://127.0.0.1:4000/api/v1/health >/dev/null; then
    echo "[Backup] Verified healthy. Pruning backups older than ${RETENTION_DAYS} days..."
    find "${BACKUP_DIR}" -name 'pglite-*.tar.gz' -type f -mtime "+${RETENTION_DAYS}" -delete
    exit 0
  fi
  sleep 2
done

echo "[Backup] Warning: health check did not pass within 30s."
exit 1
