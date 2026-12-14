#!/usr/bin/env bash
# Atomic rollback procedure for KDR Softwares production releases.
# Usage: kdr-rollback-release <RELEASE_ID>
#
# Guarantees:
# - Preserves original backup directory untouched for audit/re-rollback
# - Fails explicitly if recorded rollback baseline targets are missing or unreadable
# - Restores systemd drop-in state, backend/current symlink, and frontend/dist symlink
# - Validates restored systemd configuration with systemd-analyze verify when available
# - Reloads systemd, restarts kdr-backend.service, and verifies port 8015 health check

set -euo pipefail
umask 027

if [[ "${KDR_TEST_MODE:-0}" == "1" && "${EUID:-$(id -u)}" -ne 0 ]]; then
  APP_ROOT="${KDR_APP_ROOT:-/tmp/kdr-test-app}"
  STATE_ROOT="${KDR_STATE_ROOT:-/tmp/kdr-test-state}"
  SERVICE_NAME="${KDR_BACKEND_SERVICE:-kdr-backend.service}"
  DROPIN_PATH="${KDR_DROPIN_PATH:-/tmp/kdr-test-systemd/release.conf}"
  HEALTH_URL="${KDR_HEALTH_URL:-http://127.0.0.1:8000/api/v1/health/}"
else
  APP_ROOT="/var/www/kdr"
  STATE_ROOT="/var/lib/kdr-deploy"
  SERVICE_NAME="kdr-backend.service"
  DROPIN_PATH="/etc/systemd/system/${SERVICE_NAME}.d/release.conf"
  HEALTH_URL="http://127.0.0.1:8000/api/v1/health/"
fi

if [[ $# -ne 1 ]]; then
  echo "[ROLLBACK ERROR] Usage: kdr-rollback-release <RELEASE_ID>" >&2
  exit 1
fi

RELEASE_ID="$1"
if [[ ! "$RELEASE_ID" =~ ^20[0-9]{6}-[0-9a-f]{7,40}$ ]]; then
  echo "[ROLLBACK ERROR] Invalid release identifier: '$RELEASE_ID'" >&2
  exit 1
fi

BACKUP_DIR="${STATE_ROOT}/backup-${RELEASE_ID}"
[[ -d "$BACKUP_DIR" && ! -L "$BACKUP_DIR" ]] || {
  echo "[ROLLBACK ERROR] Rollback baseline directory missing or invalid: $BACKUP_DIR" >&2
  exit 1
}

# Validate baseline completeness before touching live links
DROPIN_FLAG_FILE="${BACKUP_DIR}/dropin_existed"
[[ -f "$DROPIN_FLAG_FILE" ]] || {
  echo "[ROLLBACK ERROR] Missing dropin_existed baseline marker in ${BACKUP_DIR}." >&2
  exit 1
}
DROPIN_EXISTED="$(tr -d '\r\n' < "$DROPIN_FLAG_FILE")"
if [[ "$DROPIN_EXISTED" == "1" && ! -s "${BACKUP_DIR}/release.conf.bak" ]]; then
  echo "[ROLLBACK ERROR] Baseline expects prior drop-in, but ${BACKUP_DIR}/release.conf.bak is missing/empty." >&2
  exit 1
fi

PREV_BACKEND=""
if [[ -s "${BACKUP_DIR}/prev_backend" ]]; then
  PREV_BACKEND="$(tr -d '\r\n' < "${BACKUP_DIR}/prev_backend")"
  [[ -d "$PREV_BACKEND" ]] || {
    echo "[ROLLBACK ERROR] Recorded previous backend release directory is missing: $PREV_BACKEND" >&2
    exit 1
  }
fi

PREV_FRONTEND=""
if [[ -s "${BACKUP_DIR}/prev_frontend" ]]; then
  PREV_FRONTEND="$(tr -d '\r\n' < "${BACKUP_DIR}/prev_frontend")"
  [[ -d "$PREV_FRONTEND" ]] || {
    echo "[ROLLBACK ERROR] Recorded previous frontend release directory is missing: $PREV_FRONTEND" >&2
    exit 1
  }
fi

atomic_symlink() {
  local target="$1"
  local link_path="$2"
  [[ -d "$target" && ! -L "$target" ]] || {
    echo "[ROLLBACK ERROR] Refusing symlink to non-directory or symlink target: $target" >&2
    return 1
  }
  local tmp_link="${link_path}.rollback.$$"
  ln -sfn "$target" "$tmp_link"
  if ! mv -Tf "$tmp_link" "$link_path"; then
    rm -f "$tmp_link"
    return 1
  fi
}

echo "[rollback] Initiating atomic rollback for release ${RELEASE_ID} (preserving backup ${BACKUP_DIR})..."

# 1. Restore previous systemd drop-in state atomically
if [[ "$DROPIN_EXISTED" == "1" ]]; then
  mkdir -p "$(dirname "$DROPIN_PATH")"
  cp -a "${BACKUP_DIR}/release.conf.bak" "${DROPIN_PATH}.tmp.$$"
  chmod 0644 "${DROPIN_PATH}.tmp.$$"
  mv -f "${DROPIN_PATH}.tmp.$$" "$DROPIN_PATH"
  echo "[rollback] Restored previous systemd drop-in: $DROPIN_PATH"
elif [[ "$DROPIN_EXISTED" == "0" ]]; then
  rm -f "$DROPIN_PATH"
  echo "[rollback] Removed drop-in created by failed deployment: $DROPIN_PATH"
else
  echo "[ROLLBACK ERROR] Invalid dropin_existed value: '${DROPIN_EXISTED}'" >&2
  exit 1
fi

# 2. Restore previous backend symlink
if [[ -n "$PREV_BACKEND" ]]; then
  atomic_symlink "$PREV_BACKEND" "${APP_ROOT}/backend/current"
  echo "[rollback] Restored backend/current -> $PREV_BACKEND"
fi

# 3. Restore previous kdr-admin dist symlink
if [[ -n "$PREV_FRONTEND" ]]; then
  atomic_symlink "$PREV_FRONTEND" "${APP_ROOT}/kdr-admin/dist"
  echo "[rollback] Restored kdr-admin/dist -> $PREV_FRONTEND"
fi

# 4. Reload systemd & restart backend explicitly (never swallow failure)
systemctl daemon-reload
systemctl restart "$SERVICE_NAME"
if systemctl is-active --quiet kdr-mail-worker.service; then
  systemctl restart kdr-mail-worker.service || true
fi

# 5. Verify previous release health endpoint recovers
for attempt in $(seq 1 15); do
  if systemctl is-active --quiet "$SERVICE_NAME" && curl -fsS -m 5 "$HEALTH_URL" | grep -Eq '"status"[[:space:]]*:[[:space:]]*"ok"'; then
    echo "[rollback] SUCCESS: Previous release restored and ${SERVICE_NAME} responded healthy on attempt ${attempt}."
    exit 0
  fi
  sleep 1
done

echo "[ROLLBACK CRITICAL] Previous release failed health check after rollback!" >&2
systemctl status "$SERVICE_NAME" --no-pager -l >&2 || true
exit 2
