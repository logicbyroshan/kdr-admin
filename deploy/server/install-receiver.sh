#!/usr/bin/env bash
# Explicit root installation script for KDR Softwares production VPS deployment receiver.
# Must be executed as root on Ubuntu 22.04 VPS (test harness overrides allowed ONLY when KDR_TEST_MODE=1 and non-root).
#
# Preserves existing .env, .venv, PostgreSQL database, shared/media, Nginx, SSL, and running service.

set -euo pipefail
umask 027

TMP_SUDO=""
cleanup() {
  if [[ -n "${TMP_SUDO:-}" && -e "${TMP_SUDO:-}" ]]; then
    rm -f "$TMP_SUDO"
  fi
}
trap cleanup EXIT

TEST_SANDBOX=0
if [[ "${KDR_TEST_MODE:-0}" == "1" && "${EUID:-$(id -u)}" -ne 0 ]]; then
  TEST_SANDBOX=1
fi

if [[ "$TEST_SANDBOX" -eq 0 && "${EUID:-$(id -u)}" -ne 0 ]]; then
  echo "[INSTALL ERROR] Please run install-receiver.sh as root." >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ "$TEST_SANDBOX" -eq 1 ]]; then
  APP_ROOT="${KDR_APP_ROOT:-/tmp/kdr-test-app}"
  STATE_ROOT="${KDR_STATE_ROOT:-/tmp/kdr-test-state}"
  SBIN_DIR="${KDR_SBIN_DIR:-/tmp/kdr-test-sbin}"
  SUDOERS_DIR="${KDR_SUDOERS_DIR:-/tmp/kdr-test-sudoers}"
  DEPLOY_USER="${KDR_DEPLOY_USER:-$(id -un)}"
  VISUDO_BIN="${KDR_VISUDO_BIN:-visudo}"
  SKIP_SSH_CHECK="${KDR_TEST_SKIP_SSH_CHECK:-1}"
else
  APP_ROOT="/projects/apps/kdr"
  STATE_ROOT="/var/lib/kdr-deploy"
  SBIN_DIR="/usr/local/sbin"
  SUDOERS_DIR="/etc/sudoers.d"
  DEPLOY_USER="kdr-deploy"
  VISUDO_BIN="visudo"
  SKIP_SSH_CHECK=0
fi

INCOMING_DIR="${STATE_ROOT}/incoming"
TRUSTED_DIR="${STATE_ROOT}/trusted"
SUDOERS_TARGET="${SUDOERS_DIR}/kdr-deploy"

echo "=== 0. Pre-flight verification of source files, VPS paths & sudoers syntax ==="
for src_file in validate-release.sh deploy-release.sh rollback-release.sh fd_copy_release.py sudoers-kdr-deploy; do
  [[ -f "${SCRIPT_DIR}/${src_file}" && ! -L "${SCRIPT_DIR}/${src_file}" ]] || {
    echo "[INSTALL ERROR] Missing or symlinked installer source file: ${SCRIPT_DIR}/${src_file}" >&2
    exit 1
  }
done

if [[ "$TEST_SANDBOX" -eq 0 ]]; then
  for req_dir in "$APP_ROOT" "${APP_ROOT}/backend" "${APP_ROOT}/frontend" "${APP_ROOT}/backend/.venv" "${APP_ROOT}/backend/shared/media"; do
    [[ -d "$req_dir" && ! -L "$req_dir" ]] || {
      echo "[INSTALL ERROR] Expected production directory missing or symlinked: ${req_dir}" >&2
      exit 1
    }
  done
  [[ -f "${APP_ROOT}/backend/.env" && ! -L "${APP_ROOT}/backend/.env" ]] || {
    echo "[INSTALL ERROR] Expected production .env missing or symlinked: ${APP_ROOT}/backend/.env" >&2
    exit 1
  }
fi

# Validate sudoers configuration BEFORE modifying /usr/local/sbin or /var/lib/kdr-deploy (prevents partial installs)
[[ ! -L "$SUDOERS_DIR" ]] || { echo "[INSTALL ERROR] Refusing symlinked SUDOERS_DIR: ${SUDOERS_DIR}" >&2; exit 1; }
mkdir -p "$SUDOERS_DIR"
TMP_SUDO="$(mktemp "${SUDOERS_DIR}/.tmp.kdr-deploy.XXXXXX")"
cp -f "${SCRIPT_DIR}/sudoers-kdr-deploy" "$TMP_SUDO"
if [[ "$TEST_SANDBOX" -eq 0 ]]; then
  chown root:root "$TMP_SUDO"
fi
chmod 0440 "$TMP_SUDO"
"$VISUDO_BIN" -cf "$TMP_SUDO" >/dev/null
echo "[OK] Pre-install visudo syntax check passed."

echo "=== 1. Verifying dedicated deployment account (${DEPLOY_USER}) ==="
if [[ "$SKIP_SSH_CHECK" -eq 0 ]]; then
  if ! id "$DEPLOY_USER" >/dev/null 2>&1; then
    echo "[INSTALL ERROR] Dedicated user '${DEPLOY_USER}' does not exist on VPS." >&2
    exit 1
  fi
  DEPLOY_HOME="$(getent passwd "$DEPLOY_USER" | cut -d: -f6)"
  AUTH_KEYS="${DEPLOY_HOME}/.ssh/authorized_keys"
  if [[ -L "$DEPLOY_HOME" || ! -f "$AUTH_KEYS" || -L "$AUTH_KEYS" || -L "${DEPLOY_HOME}/.ssh" ]]; then
    echo "[INSTALL ERROR] Missing or symlinked SSH home/authorized_keys at ${AUTH_KEYS}." >&2
    exit 1
  fi
  chmod 700 "${DEPLOY_HOME}/.ssh"
  chmod 600 "$AUTH_KEYS"
  chown -R "${DEPLOY_USER}:${DEPLOY_USER}" "${DEPLOY_HOME}/.ssh"
  echo "[OK] Verified ${DEPLOY_USER} account and SSH key permissions."
else
  echo "[OK] Sandbox test mode: skipped host SSH user check."
fi

echo "=== 2. Creating staging, root-trusted & release directories safely ==="
for check_path in "$STATE_ROOT" "$INCOMING_DIR" "$TRUSTED_DIR"; do
  if [[ -L "$check_path" ]]; then
    echo "[INSTALL ERROR] Refusing symlinked state directory: ${check_path}" >&2
    exit 1
  fi
done

mkdir -p "$STATE_ROOT" "$INCOMING_DIR" "$TRUSTED_DIR" "${APP_ROOT}/backend/releases" "${APP_ROOT}/frontend/releases"
if [[ "$TEST_SANDBOX" -eq 0 ]]; then
  chown root:"${DEPLOY_USER}" "$STATE_ROOT"
  chown "${DEPLOY_USER}:${DEPLOY_USER}" "$INCOMING_DIR"
  chown root:root "$TRUSTED_DIR"
fi
chmod 0750 "$STATE_ROOT"
chmod 0750 "$INCOMING_DIR"
chmod 0700 "$TRUSTED_DIR"
echo "[OK] Incoming (${INCOMING_DIR}) and root-trusted (${TRUSTED_DIR}) staging directories ready."

echo "=== 3. Installing root-owned receiver scripts into ${SBIN_DIR} ==="
[[ ! -L "$SBIN_DIR" ]] || { echo "[INSTALL ERROR] Refusing symlinked SBIN_DIR: ${SBIN_DIR}" >&2; exit 1; }
mkdir -p "$SBIN_DIR"
if [[ "$TEST_SANDBOX" -eq 0 ]]; then
  install -o root -g root -m 0750 "${SCRIPT_DIR}/validate-release.sh" "${SBIN_DIR}/kdr-validate-release"
  install -o root -g root -m 0750 "${SCRIPT_DIR}/deploy-release.sh"   "${SBIN_DIR}/kdr-deploy-release"
  install -o root -g root -m 0750 "${SCRIPT_DIR}/rollback-release.sh" "${SBIN_DIR}/kdr-rollback-release"
  install -o root -g root -m 0750 "${SCRIPT_DIR}/fd_copy_release.py"  "${SBIN_DIR}/kdr-fd-copy"
else
  install -m 0750 "${SCRIPT_DIR}/validate-release.sh" "${SBIN_DIR}/kdr-validate-release"
  install -m 0750 "${SCRIPT_DIR}/deploy-release.sh"   "${SBIN_DIR}/kdr-deploy-release"
  install -m 0750 "${SCRIPT_DIR}/rollback-release.sh" "${SBIN_DIR}/kdr-rollback-release"
  install -m 0750 "${SCRIPT_DIR}/fd_copy_release.py"  "${SBIN_DIR}/kdr-fd-copy"
fi
echo "[OK] Receiver scripts installed (mode 0750)."

echo "=== 4. Installing & validating restrictive sudoers policy atomically ==="
mv -f "$TMP_SUDO" "$SUDOERS_TARGET"
TMP_SUDO=""

if [[ "$TEST_SANDBOX" -eq 0 ]]; then
  chown root:root "$SUDOERS_TARGET"
fi
chmod 0440 "$SUDOERS_TARGET"
"$VISUDO_BIN" -cf "$SUDOERS_TARGET" >/dev/null
echo "[OK] Installed and verified ${SUDOERS_TARGET} (mode 0440)."

echo "=== 5. Inspecting existing production service & baseline (read-only) ==="
echo "  Backend current symlink : $(readlink -f "${APP_ROOT}/backend/current" 2>/dev/null || echo 'not set')"
echo "  Frontend dist symlink   : $(readlink -f "${APP_ROOT}/frontend/dist" 2>/dev/null || echo 'not set')"
echo "  Backend .venv python    : $("${APP_ROOT}/backend/.venv/bin/python" --version 2>/dev/null || echo 'not found')"
echo "  Backend gunicorn binary : $(test -x "${APP_ROOT}/backend/.venv/bin/gunicorn" && echo 'present' || echo 'missing')"
SVC_ACTIVE="$(systemctl is-active kdr-backend.service 2>/dev/null || echo 'unknown')"
SVC_PROPS="$(systemctl show kdr-backend.service --property=WorkingDirectory,ExecStart,ActiveState --no-pager 2>/dev/null || true)"
echo "  Service active state    : ${SVC_ACTIVE}"
if [[ -n "$SVC_PROPS" ]]; then
  echo "$SVC_PROPS" | sed 's/^/  /'
fi
echo "  Installed receiver files:"
ls -la "${SBIN_DIR}/kdr-validate-release" "${SBIN_DIR}/kdr-deploy-release" "${SBIN_DIR}/kdr-rollback-release" "${SBIN_DIR}/kdr-fd-copy" "${SUDOERS_TARGET}" 2>/dev/null | sed 's/^/  /' || true

echo "=== Installation Complete ==="
echo "Next: test 'sudo -l' restrictions via SSH as ${DEPLOY_USER} and run a --dry-run release test."
