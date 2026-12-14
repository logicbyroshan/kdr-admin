#!/usr/bin/env bash
# Root-owned atomic release receiver for KDR Softwares production VPS.
# Usage:
#   kdr-deploy-release <RELEASE_ID> [--sha <COMMIT_SHA>] [--dry-run] [--preflight]
#   (Manual root-only emergency flag outside sudo: --allow-pending-migrations)
#
# Security & reliability guarantees:
# - Eliminates archive TOCTOU via open(O_NOFOLLOW) + fstat() + nlink==1 FD copy into root-owned 0700/0400 snapshot
# - Never follows symlinks during copy, chown (fchown), or chmod (fchmod)
# - Inspects actual systemd unit/drop-in configuration and preserves all production Gunicorn flags
# - Validates generated systemd unit + release drop-in with systemd-analyze verify before live mutation
# - Re-verifies SHA-256 on verified O_NOFOLLOW descriptors immediately before tar extraction
# - Arms automatic fail-closed rollback across drop-in write, daemon-reload, restart, health check,
#   frontend symlink switch, and public smoke checks

set -euo pipefail
umask 027

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ "${KDR_TEST_MODE:-0}" == "1" && "${EUID:-$(id -u)}" -ne 0 ]]; then
  APP_ROOT="${KDR_APP_ROOT:-/tmp/kdr-test-app}"
  INCOMING_ROOT="${KDR_STAGING_ROOT:-/tmp/kdr-test-incoming}"
  STATE_ROOT="${KDR_STATE_ROOT:-/tmp/kdr-test-state}"
  SERVICE_NAME="${KDR_BACKEND_SERVICE:-kdr-backend.service}"
  DROPIN_PATH="${KDR_DROPIN_PATH:-/tmp/kdr-test-systemd/release.conf}"
  DROPIN_DIR="$(dirname "$DROPIN_PATH")"
  UNIT_OVERRIDE_FILE="${KDR_SYSTEMD_UNIT_PATH:-}"
  LOCAL_HEALTH_URL="${KDR_HEALTH_URL:-http://127.0.0.1:8000/api/v1/health/}"
  LOCAL_API_CHECK_URL="${KDR_LOCAL_API_URL:-http://127.0.0.1:8000/api/v1/products/}"
  PUBLIC_BASE_URL="${KDR_PUBLIC_URL:-https://admin.kdrsoftwares.in}"
  VALIDATE_BIN="${KDR_VALIDATE_BIN:-/usr/local/sbin/kdr-validate-release}"
  ROLLBACK_BIN="${KDR_ROLLBACK_BIN:-/usr/local/sbin/kdr-rollback-release}"
  FD_COPY_BIN="${KDR_FD_COPY_BIN:-${SCRIPT_DIR}/fd_copy_release.py}"
  TRUSTED_ROOT="${STATE_ROOT}/trusted"
  RUNNING_AS_ROOT=0
else
  # Hardcoded production paths when root — never allow env override escalation via sudo
  APP_ROOT="/var/www/kdr"
  INCOMING_ROOT="/var/lib/kdr-deploy/incoming"
  STATE_ROOT="/var/lib/kdr-deploy"
  TRUSTED_ROOT="/var/lib/kdr-deploy/trusted"
  SERVICE_NAME="kdr-backend.service"
  DROPIN_DIR="/etc/systemd/system/${SERVICE_NAME}.d"
  DROPIN_PATH="${DROPIN_DIR}/release.conf"
  UNIT_OVERRIDE_FILE=""
  LOCAL_HEALTH_URL="http://127.0.0.1:8000/api/v1/health/"
  LOCAL_API_CHECK_URL="http://127.0.0.1:8000/api/v1/products/"
  PUBLIC_BASE_URL="https://admin.kdrsoftwares.in"
  VALIDATE_BIN="/usr/local/sbin/kdr-validate-release"
  ROLLBACK_BIN="/usr/local/sbin/kdr-rollback-release"
  if [[ -f "${SCRIPT_DIR}/kdr-fd-copy" ]]; then
    FD_COPY_BIN="${SCRIPT_DIR}/kdr-fd-copy"
  elif [[ -f "/usr/local/sbin/kdr-fd-copy" ]]; then
    FD_COPY_BIN="/usr/local/sbin/kdr-fd-copy"
  else
    FD_COPY_BIN="${SCRIPT_DIR}/fd_copy_release.py"
  fi
  RUNNING_AS_ROOT=1
fi

RELEASE_ID=""
EXPECTED_SHA=""
DRY_RUN=0
PREFLIGHT_ONLY=0
ALLOW_PENDING_MIGRATIONS=0
LIVE_MUTATED=0
TRUSTED_STAGE=""
PREFLIGHT_DIR=""
VERIFY_UNIT_DIR=""

if [[ $# -eq 0 ]]; then
  echo "[DEPLOY ERROR] Missing release identifier." >&2
  exit 1
fi

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run)
      [[ "$DRY_RUN" -eq 0 ]] || { echo "[DEPLOY ERROR] Duplicate --dry-run flag." >&2; exit 1; }
      DRY_RUN=1
      shift
      ;;
    --preflight)
      [[ "$PREFLIGHT_ONLY" -eq 0 ]] || { echo "[DEPLOY ERROR] Duplicate --preflight flag." >&2; exit 1; }
      PREFLIGHT_ONLY=1
      shift
      ;;
    --allow-pending-migrations)
      if [[ -n "${SUDO_USER:-}${SUDO_COMMAND:-}${SUDO_UID:-}${SUDO_GID:-}" ]]; then
        echo "[DEPLOY ERROR] --allow-pending-migrations cannot be invoked via sudo." >&2
        exit 1
      fi
      ALLOW_PENDING_MIGRATIONS=1
      shift
      ;;
    --sha)
      [[ $# -ge 2 ]] || { echo "[DEPLOY ERROR] --sha requires a commit hash argument." >&2; exit 1; }
      [[ -z "$EXPECTED_SHA" ]] || { echo "[DEPLOY ERROR] Duplicate --sha argument." >&2; exit 1; }
      EXPECTED_SHA="$2"
      shift 2
      ;;
    -*)
      echo "[DEPLOY ERROR] Unknown option: $1" >&2
      exit 1
      ;;
    *)
      if [[ -z "$RELEASE_ID" ]]; then
        RELEASE_ID="$1"
        shift
      else
        echo "[DEPLOY ERROR] Unexpected extra argument: $1" >&2
        exit 1
      fi
      ;;
  esac
done

if [[ ! "$RELEASE_ID" =~ ^20[0-9]{6}-[0-9a-f]{7,40}$ ]]; then
  echo "[DEPLOY ERROR] Invalid release ID: '$RELEASE_ID'" >&2
  exit 1
fi
if [[ -n "$EXPECTED_SHA" && ! "$EXPECTED_SHA" =~ ^[0-9a-f]{7,40}$ ]]; then
  echo "[DEPLOY ERROR] Invalid commit SHA format: '$EXPECTED_SHA'" >&2
  exit 1
fi

BACKEND_VENV="${APP_ROOT}/backend/.venv"
BACKEND_ENV="${APP_ROOT}/backend/.env"
SHARED_MEDIA="${APP_ROOT}/backend/shared/media"
BACKEND_RELEASES="${APP_ROOT}/backend/releases"
FRONTEND_RELEASES="${APP_ROOT}/kdr-admin/releases"
TARGET_BACKEND="${BACKEND_RELEASES}/${RELEASE_ID}"
TARGET_FRONTEND="${FRONTEND_RELEASES}/${RELEASE_ID}"
INCOMING_STAGE="${INCOMING_ROOT}/${RELEASE_ID}"
TRUSTED_STAGE="${TRUSTED_ROOT}/${RELEASE_ID}"
BACKUP_DIR="${STATE_ROOT}/backup-${RELEASE_ID}"
BASELINE_EXECSTART_FILE="${STATE_ROOT}/baseline_execstart"
TMP_DROPIN=""

cleanup_and_rollback() {
  local exit_code=$?
  if [[ "$exit_code" -ne 0 && "$LIVE_MUTATED" -eq 1 ]]; then
    echo "[DEPLOY ERROR] Live activation or smoke check failed (exit=${exit_code}); invoking automatic rollback..." >&2
    if ! "$ROLLBACK_BIN" "$RELEASE_ID"; then
      echo "[DEPLOY CRITICAL] Automatic rollback failed!" >&2
    fi
  fi
  if [[ -n "${TMP_DROPIN:-}" && -f "${TMP_DROPIN:-}" ]]; then
    rm -f "$TMP_DROPIN"
  fi
  if [[ -n "${PREFLIGHT_DIR:-}" && -d "${PREFLIGHT_DIR:-}" ]]; then
    rm -rf "$PREFLIGHT_DIR"
  fi
  if [[ -n "${VERIFY_UNIT_DIR:-}" && -d "${VERIFY_UNIT_DIR:-}" ]]; then
    rm -rf "$VERIFY_UNIT_DIR"
  fi
  if [[ -n "${TRUSTED_STAGE:-}" && -d "${TRUSTED_STAGE:-}" ]]; then
    chmod -R u+rwX "$TRUSTED_STAGE" 2>/dev/null || true
    rm -rf "$TRUSTED_STAGE"
  fi
  exit "$exit_code"
}
trap cleanup_and_rollback EXIT

echo "============================================================"
echo "[deploy] Starting KDR release pipeline: ${RELEASE_ID} (dry_run=${DRY_RUN}, preflight=${PREFLIGHT_ONLY})"
echo "============================================================"

# 1. Race-resistant FD copy: open incoming with O_NOFOLLOW + fstat(S_ISREG, nlink==1) and stream from verified FD
[[ -f "$FD_COPY_BIN" ]] || { echo "[DEPLOY ERROR] Missing FD copy helper: $FD_COPY_BIN" >&2; exit 1; }
python3 "$FD_COPY_BIN" "$INCOMING_ROOT" "$RELEASE_ID" "$TRUSTED_ROOT" "$RUNNING_AS_ROOT"

# 2. Validate immutable root-owned snapshot
if [[ "$RUNNING_AS_ROOT" -eq 1 ]]; then
  if [[ -n "$EXPECTED_SHA" ]]; then
    "$VALIDATE_BIN" "$RELEASE_ID" "$EXPECTED_SHA"
  else
    "$VALIDATE_BIN" "$RELEASE_ID"
  fi
else
  if [[ -n "$EXPECTED_SHA" ]]; then
    KDR_STAGING_ROOT="$TRUSTED_ROOT" "$VALIDATE_BIN" "$RELEASE_ID" "$EXPECTED_SHA"
  else
    KDR_STAGING_ROOT="$TRUSTED_ROOT" "$VALIDATE_BIN" "$RELEASE_ID"
  fi
fi

# 3. Verify preserved production prerequisites & reject symlinked base paths
for req_dir in "$APP_ROOT" "${APP_ROOT}/backend" "${APP_ROOT}/kdr-admin" "$BACKEND_RELEASES" "$FRONTEND_RELEASES" "$SHARED_MEDIA"; do
  [[ -d "$req_dir" && ! -L "$req_dir" ]] || { echo "[DEPLOY ERROR] Missing or symlinked required directory: $req_dir" >&2; exit 1; }
done
[[ -x "${BACKEND_VENV}/bin/python" ]] || { echo "[DEPLOY ERROR] Missing production venv python: ${BACKEND_VENV}/bin/python" >&2; exit 1; }
[[ -x "${BACKEND_VENV}/bin/gunicorn" ]] || { echo "[DEPLOY ERROR] Missing production gunicorn: ${BACKEND_VENV}/bin/gunicorn" >&2; exit 1; }
[[ -f "$BACKEND_ENV" && ! -L "$BACKEND_ENV" ]] || { echo "[DEPLOY ERROR] Missing or symlinked production .env: $BACKEND_ENV" >&2; exit 1; }
[[ ! -e "$TARGET_BACKEND" ]] || { echo "[DEPLOY ERROR] Backend release already exists (immutable guard): $TARGET_BACKEND" >&2; exit 1; }
[[ ! -e "$TARGET_FRONTEND" ]] || { echo "[DEPLOY ERROR] Frontend release already exists (immutable guard): $TARGET_FRONTEND" >&2; exit 1; }

capture_systemd_unit_text() {
  local raw=""
  raw="$(systemctl cat "$SERVICE_NAME" 2>/dev/null || true)"
  if [[ -n "$raw" && "$raw" == *"[Service]"* ]]; then
    printf '%s\n' "$raw"
    return 0
  fi
  if [[ -n "$UNIT_OVERRIDE_FILE" && -f "$UNIT_OVERRIDE_FILE" ]]; then
    printf '# %s\n' "$UNIT_OVERRIDE_FILE"
    cat "$UNIT_OVERRIDE_FILE"
    if [[ -d "$DROPIN_DIR" ]]; then
      for conf in "$DROPIN_DIR"/*.conf; do
        [[ -f "$conf" ]] || continue
        printf '\n# %s\n' "$conf"
        cat "$conf"
      done
    fi
    return 0
  fi
  for candidate in "/etc/systemd/system/${SERVICE_NAME}" "/lib/systemd/system/${SERVICE_NAME}" "/usr/lib/systemd/system/${SERVICE_NAME}"; do
    if [[ -f "$candidate" ]]; then
      printf '# %s\n' "$candidate"
      cat "$candidate"
      if [[ -d "$DROPIN_DIR" ]]; then
        for conf in "$DROPIN_DIR"/*.conf; do
          [[ -f "$conf" ]] || continue
          printf '\n# %s\n' "$conf"
          cat "$conf"
        done
      fi
      return 0
    fi
  done
  return 1
}

# Build & validate systemd drop-in BEFORE live mutation, preserving all existing Gunicorn configuration
prepare_and_verify_systemd_dropin() {
  local target_backend="$1"
  local out_dropin="$2"
  local unit_dump=""
  unit_dump="$(capture_systemd_unit_text || true)"
  if [[ -z "$unit_dump" ]]; then
    echo "[DEPLOY ERROR] Unable to inspect systemd unit configuration for ${SERVICE_NAME}." >&2
    exit 1
  fi

  local resolved_exec
  resolved_exec="$(python3 - "$unit_dump" "$target_backend" "$APP_ROOT" "$BASELINE_EXECSTART_FILE" "$BACKEND_ENV" "$out_dropin" <<'PYEOF'
import os
import re
import shlex
import sys

unit_dump, target_backend, app_root, baseline_file, backend_env, out_dropin = sys.argv[1:7]

def parse_sections(dump_text: str):
    sections = []
    cur_header = None
    cur_lines = []
    for raw in dump_text.splitlines():
        if raw.startswith("# /") or raw.startswith("# C:\\") or re.match(r"^# .*\.conf$", raw) or re.match(r"^# .*\.service$", raw):
            if cur_header is not None or cur_lines:
                sections.append((cur_header or "", "\n".join(cur_lines)))
            cur_header = raw[2:].strip()
            cur_lines = []
        else:
            cur_lines.append(raw)
    if cur_header is not None or cur_lines:
        sections.append((cur_header or "", "\n".join(cur_lines)))
    return sections

def join_continuations(text: str):
    out = []
    buf = ""
    for raw in text.splitlines():
        s = raw.rstrip()
        if not buf and (not s.strip() or s.lstrip().startswith(("#", ";"))):
            continue
        if s.endswith("\\"):
            buf += s[:-1] + " "
        else:
            buf += s
            out.append(buf)
            buf = ""
    if buf:
        out.append(buf)
    return out

def extract_service_exec(sections):
    exec_list = []
    has_config_or_env = False
    for header, body in sections:
        # Exclude prior kdr-deploy-release managed drop-in so we always inherit real operator config
        if header.endswith("release.conf") and "# Managed atomically by kdr-deploy-release" in body:
            continue
        cur_section = ""
        for line in join_continuations(body):
            stripped = line.strip()
            if stripped.startswith("[") and stripped.endswith("]"):
                cur_section = stripped
                continue
            if cur_section != "[Service]" or "=" not in stripped:
                continue
            k, v = [p.strip() for p in stripped.split("=", 1)]
            if k == "ExecStart":
                if v == "":
                    exec_list.clear()
                else:
                    exec_list.append(v)
            elif k in ("Environment", "EnvironmentFile") and ("GUNICORN" in v or "PORT" in v):
                has_config_or_env = True
    return (exec_list[-1] if exec_list else ""), has_config_or_env

sections = parse_sections(unit_dump)
raw_exec, has_env_bind = extract_service_exec(sections)

if not raw_exec and os.path.isfile(baseline_file):
    raw_exec = open(baseline_file, "r", encoding="utf-8").read().strip()

if not raw_exec:
    raise SystemExit("[DEPLOY ERROR] Could not inspect existing ExecStart in production systemd configuration (refusing unsafe defaults).")

# Strip optional systemd prefix characters (@, -, :, +, !, !!) before tokenizing
prefix = ""
m_pref = re.match(r"^(@|-|:|\+|!!|!)+", raw_exec)
cmd_body = raw_exec
if m_pref:
    prefix = m_pref.group(0)
    cmd_body = raw_exec[len(prefix):].lstrip()

tokens = shlex.split(cmd_body)
if not tokens:
    raise SystemExit("[DEPLOY ERROR] Parsed empty ExecStart command from systemd unit.")

# Validate it invokes gunicorn (never allow arbitrary non-gunicorn ExecStart silently)
is_gunicorn = os.path.basename(tokens[0]).startswith("gunicorn") or (len(tokens) >= 3 and tokens[1] == "-m" and tokens[2] == "gunicorn")
if not is_gunicorn:
    raise SystemExit(f"[DEPLOY ERROR] Existing ExecStart does not appear to invoke gunicorn: {tokens[0]!r}")

# Update --chdir (if present) and any release/current path cleanly while preserving ALL other flags verbatim
new_tokens = []
i = 0
updated_chdir = False
rel_prefixes = (f"{app_root}/backend/releases/", "/var/www/kdr/backend/releases/")
cur_paths = (f"{app_root}/backend/current", "/var/www/kdr/backend/current")
while i < len(tokens):
    tok = tokens[i]
    if tok == "--chdir" and i + 1 < len(tokens):
        new_tokens.extend(["--chdir", target_backend])
        updated_chdir = True
        i += 2
        continue
    if tok.startswith("--chdir="):
        new_tokens.append(f"--chdir={target_backend}")
        updated_chdir = True
        i += 1
        continue
    replaced = tok
    for pref in rel_prefixes:
        if pref in tok:
            replaced = re.sub(re.escape(pref) + r"[^/ ]+", target_backend, tok)
            break
    else:
        for cp in cur_paths:
            if tok == cp or tok.startswith(cp + "/"):
                replaced = target_backend + tok[len(cp):]
                break
    new_tokens.append(replaced)
    i += 1

# Enforce port 8000 if bind flag is on CLI, while also allowing -c/--config or env config files
cli_binds = []
j = 0
has_config_flag = False
while j < len(new_tokens):
    t = new_tokens[j]
    if t in ("-c", "--config") or t.startswith("--config="):
        has_config_flag = True
    elif t in ("-b", "--bind") and j + 1 < len(new_tokens):
        cli_binds.append(new_tokens[j + 1])
        j += 2
        continue
    elif t.startswith("--bind="):
        cli_binds.append(t.split("=", 1)[1])
    elif t.startswith("-b") and len(t) > 2:
        cli_binds.append(t[2:])
    j += 1

if cli_binds:
    if not any("127.0.0.1:8000" in b or ":8000" in b for b in cli_binds):
        raise SystemExit(f"[DEPLOY ERROR] Existing Gunicorn CLI --bind ({cli_binds}) missing required port 8000.")
elif not (has_config_flag or has_env_bind):
    raise SystemExit("[DEPLOY ERROR] Existing Gunicorn ExecStart missing port 8000 bind or -c/--config setting.")

def systemd_quote(tok: str) -> str:
    if re.fullmatch(r"[A-Za-z0-9_./:=+-]+", tok):
        return tok
    escaped = tok.replace("\\", "\\\\").replace('"', '\\"')
    return f'"{escaped}"'

exec_str = prefix + " ".join(systemd_quote(t) for t in new_tokens)

dropin_content = (
    f"# Managed atomically by kdr-deploy-release\n"
    f"[Service]\n"
    f"WorkingDirectory={target_backend}\n"
    f"EnvironmentFile={backend_env}\n"
    f"ExecStart=\n"
    f"ExecStart={exec_str}\n"
)
with open(out_dropin, "w", encoding="utf-8") as fh:
    fh.write(dropin_content)

# Emit raw original unmanaged ExecStart (line 1) only when needed for baseline capture
print(raw_exec)
PYEOF
)"

  VERIFY_UNIT_DIR="$(mktemp -d)"
  chmod 0700 "$VERIFY_UNIT_DIR"
  mkdir -p "${VERIFY_UNIT_DIR}/${SERVICE_NAME}.d"
  cp -f "$out_dropin" "${VERIFY_UNIT_DIR}/${SERVICE_NAME}.d/release.conf"

  # Build clean base unit for systemd-analyze verify using strict section header detection
  python3 - "$unit_dump" "${VERIFY_UNIT_DIR}/${SERVICE_NAME}" <<'PYEOF'
import re, sys
unit_dump, out_unit = sys.argv[1:3]
lines = []
skip = False
for raw in unit_dump.splitlines():
    if raw.startswith("# /") or raw.startswith("# C:\\") or re.match(r"^# .*\.(conf|service)$", raw):
        header = raw[2:].strip()
        skip = header.endswith("release.conf")
        continue
    if not skip:
        lines.append(raw)
content = "\n".join(lines).strip()
if "[Service]" not in content:
    content = "[Unit]\nDescription=KDR Backend Verification\n\n[Service]\nType=simple\n"
with open(out_unit, "w", encoding="utf-8") as fh:
    fh.write(content + "\n")
PYEOF

  if command -v systemd-analyze >/dev/null 2>&1; then
    echo "[deploy] Validating generated unit configuration via systemd-analyze verify..." >&2
    local sa_out=""
    if ! sa_out="$(systemd-analyze verify --man=no "${VERIFY_UNIT_DIR}/${SERVICE_NAME}" 2>&1)"; then
      printf '%s\n' "$sa_out" >&2
      echo "[DEPLOY ERROR] systemd-analyze verify failed for generated drop-in unit!" >&2
      exit 1
    fi
    if printf '%s\n' "$sa_out" | grep -qE "(${VERIFY_UNIT_DIR}|${SERVICE_NAME}|release\.conf)"; then
      printf '%s\n' "$sa_out" >&2
      echo "[DEPLOY ERROR] systemd-analyze verify reported unit/drop-in errors!" >&2
      exit 1
    fi
  fi

  rm -rf "$VERIFY_UNIT_DIR"
  VERIFY_UNIT_DIR=""
  printf '%s' "$resolved_exec"
}

run_backend_preflight() {
  local work_dir="$1"
  echo "[preflight] Verifying Python dependencies inside preserved .venv..."
  "${BACKEND_VENV}/bin/python" -c "import django, rest_framework, corsheaders, psycopg2, dotenv, PIL"

  echo "[preflight] Running Django deployment checks (with production .env)..."
  (
    set -a
    # shellcheck disable=SC1090
    source "$BACKEND_ENV"
    set +a
    cd "$work_dir"
    "${BACKEND_VENV}/bin/python" manage.py check --deploy --fail-level ERROR

    if [[ "$ALLOW_PENDING_MIGRATIONS" -ne 1 ]]; then
      echo "[preflight] Checking for unapplied database migrations (fail-closed guard)..."
      if ! "${BACKEND_VENV}/bin/python" manage.py migrate --check >/dev/null 2>&1; then
        echo "[DEPLOY BLOCKER] Pending unapplied database migrations detected!" >&2
        "${BACKEND_VENV}/bin/python" manage.py showmigrations --plan | grep '\[ \]' >&2 || true
        echo "[DEPLOY BLOCKER] Refusing live switch until migrations are reviewed and applied safely on VPS." >&2
        exit 3
      fi
    fi
  )
}

reverify_trusted_checksums() {
  python3 - "$TRUSTED_STAGE" "$RELEASE_ID" <<'PYEOF'
import hashlib, os, re, stat, sys
stage, rel = sys.argv[1:3]
expected = {f"backend-{rel}.tar.gz", f"frontend-{rel}.tar.gz", f"release-{rel}.json"}
is_posix = os.name == "posix"
sum_path = os.path.join(stage, "SHA256SUMS")
if os.path.islink(sum_path):
    raise SystemExit("SHA256SUMS cannot be a symlink")
text = open(sum_path, "r", encoding="utf-8").read()
recorded = {}
for line in text.splitlines():
    s = line.strip()
    if not s:
        continue
    h, f = s.split()
    recorded[f.lstrip("*")] = h.lower()
if set(recorded.keys()) != expected:
    raise SystemExit("Pre-extraction SHA256SUMS coverage mismatch")
for fname, exp in recorded.items():
    flags = os.O_RDONLY | ((os.O_NOFOLLOW | getattr(os, "O_NONBLOCK", 0)) if is_posix else getattr(os, "O_BINARY", 0))
    fd = os.open(os.path.join(stage, fname), flags)
    try:
        st = os.fstat(fd)
        if not stat.S_ISREG(st.st_mode):
            raise SystemExit(f"Non-regular file in trusted snapshot: {fname}")
        h = hashlib.sha256()
        with os.fdopen(fd, "rb", closefd=False) as fobj:
            while True:
                c = fobj.read(65536)
                if not c:
                    break
                h.update(c)
        if h.hexdigest() != exp:
            raise SystemExit(f"Pre-extraction checksum mismatch for {fname}")
    finally:
        os.close(fd)
PYEOF
}

verify_rollback_prerequisites() {
  [[ -x "$ROLLBACK_BIN" ]] || { echo "[DEPLOY ERROR] Missing or non-executable rollback receiver: $ROLLBACK_BIN" >&2; exit 1; }
  [[ ! -e "$BACKUP_DIR" ]] || { echo "[DEPLOY ERROR] Backup directory already exists (immutable guard): $BACKUP_DIR" >&2; exit 1; }

  if [[ -L "${APP_ROOT}/backend/current" ]]; then
    local prev_be
    prev_be="$(readlink -f "${APP_ROOT}/backend/current" 2>/dev/null || true)"
    [[ -n "$prev_be" && -d "$prev_be" ]] || { echo "[DEPLOY ERROR] Existing backend/current symlink target invalid: '${prev_be}'" >&2; exit 1; }
  elif [[ -e "${APP_ROOT}/backend/current" ]]; then
    echo "[DEPLOY ERROR] ${APP_ROOT}/backend/current exists and is not a symlink." >&2
    exit 1
  fi

  if [[ -L "${APP_ROOT}/kdr-admin/dist" ]]; then
    local prev_fe
    prev_fe="$(readlink -f "${APP_ROOT}/kdr-admin/dist" 2>/dev/null || true)"
    [[ -n "$prev_fe" && -d "$prev_fe" ]] || { echo "[DEPLOY ERROR] Existing kdr-admin/dist symlink target invalid: '${prev_fe}'" >&2; exit 1; }
  elif [[ -e "${APP_ROOT}/kdr-admin/dist" ]]; then
    echo "[DEPLOY ERROR] ${APP_ROOT}/kdr-admin/dist exists and is not a symlink." >&2
    exit 1
  fi
}

# 4. Safe Dry-Run / Preflight Mode (zero mutations to live releases, symlinks, DB, or systemd)
if [[ "$DRY_RUN" -eq 1 || "$PREFLIGHT_ONLY" -eq 1 ]]; then
  verify_rollback_prerequisites
  PREFLIGHT_DIR="$(mktemp -d)"
  chmod 0700 "$PREFLIGHT_DIR"
  reverify_trusted_checksums
  mkdir -p "${PREFLIGHT_DIR}/backend" "${PREFLIGHT_DIR}/frontend"
  tar --no-same-owner --no-same-permissions --no-overwrite-dir -xzf "${TRUSTED_STAGE}/backend-${RELEASE_ID}.tar.gz" -C "${PREFLIGHT_DIR}/backend"
  tar --no-same-owner --no-same-permissions --no-overwrite-dir -xzf "${TRUSTED_STAGE}/frontend-${RELEASE_ID}.tar.gz" -C "${PREFLIGHT_DIR}/frontend"
  [[ -f "${PREFLIGHT_DIR}/frontend/index.html" ]] || { echo "[DEPLOY ERROR] Preflight frontend extraction missing index.html." >&2; exit 1; }
  ln -sfn "$BACKEND_ENV" "${PREFLIGHT_DIR}/backend/.env"
  ln -sfn "$SHARED_MEDIA" "${PREFLIGHT_DIR}/backend/media"
  run_backend_preflight "${PREFLIGHT_DIR}/backend"

  PREFLIGHT_DROPIN="${PREFLIGHT_DIR}/release.conf.preview"
  prepare_and_verify_systemd_dropin "${PREFLIGHT_DIR}/backend" "$PREFLIGHT_DROPIN" >/dev/null

  systemctl is-active --quiet "$SERVICE_NAME" && echo "[preflight] Service ${SERVICE_NAME} is currently active." || true
  echo "[preflight] Rollback prerequisites, archives, Django checks, migrations, and systemd unit verified cleanly."
  echo "[preflight] Verified release ${RELEASE_ID} safely with zero production mutations."
  exit 0
fi

# 5. Capture & validate rollback baselines BEFORE creating or switching live state
verify_rollback_prerequisites
mkdir -p "$BACKUP_DIR" "$BACKEND_RELEASES" "$FRONTEND_RELEASES"
chmod 0700 "$BACKUP_DIR"

if [[ -L "${APP_ROOT}/backend/current" ]]; then
  PREV_BACKEND="$(readlink -f "${APP_ROOT}/backend/current" 2>/dev/null || true)"
  [[ -n "$PREV_BACKEND" && -d "$PREV_BACKEND" ]] || { echo "[DEPLOY ERROR] Existing backend/current symlink target invalid: '${PREV_BACKEND}'" >&2; exit 1; }
  printf '%s\n' "$PREV_BACKEND" > "${BACKUP_DIR}/prev_backend"
elif [[ -e "${APP_ROOT}/backend/current" ]]; then
  echo "[DEPLOY ERROR] ${APP_ROOT}/backend/current exists and is not a symlink." >&2
  exit 1
fi

if [[ -L "${APP_ROOT}/kdr-admin/dist" ]]; then
  PREV_FRONTEND="$(readlink -f "${APP_ROOT}/kdr-admin/dist" 2>/dev/null || true)"
  [[ -n "$PREV_FRONTEND" && -d "$PREV_FRONTEND" ]] || { echo "[DEPLOY ERROR] Existing kdr-admin/dist symlink target invalid: '${PREV_FRONTEND}'" >&2; exit 1; }
  printf '%s\n' "$PREV_FRONTEND" > "${BACKUP_DIR}/prev_frontend"
elif [[ -e "${APP_ROOT}/kdr-admin/dist" ]]; then
  echo "[DEPLOY ERROR] ${APP_ROOT}/kdr-admin/dist exists and is not a symlink." >&2
  exit 1
fi

if [[ -f "$DROPIN_PATH" ]]; then
  echo "1" > "${BACKUP_DIR}/dropin_existed"
  cp -a "$DROPIN_PATH" "${BACKUP_DIR}/release.conf.bak"
  [[ -s "${BACKUP_DIR}/release.conf.bak" ]] || { echo "[DEPLOY ERROR] Failed to capture readable systemd drop-in backup." >&2; exit 1; }
else
  echo "0" > "${BACKUP_DIR}/dropin_existed"
fi

# Lock backup files read-only so they remain intact across rollback
chmod 0400 "${BACKUP_DIR}"/*

echo "[deploy] Validated rollback baseline:"
echo "  previous backend : $(cat "${BACKUP_DIR}/prev_backend" 2>/dev/null || echo 'none')"
echo "  previous frontend: $(cat "${BACKUP_DIR}/prev_frontend" 2>/dev/null || echo 'none')"

# 6. Re-verify checksums immediately before extracting root-trusted snapshot
reverify_trusted_checksums
mkdir -p "$TARGET_BACKEND" "$TARGET_FRONTEND"
tar --no-same-owner --no-same-permissions --no-overwrite-dir -xzf "${TRUSTED_STAGE}/backend-${RELEASE_ID}.tar.gz" -C "$TARGET_BACKEND"
tar --no-same-owner --no-same-permissions --no-overwrite-dir -xzf "${TRUSTED_STAGE}/frontend-${RELEASE_ID}.tar.gz" -C "$TARGET_FRONTEND"
cp -f "${TRUSTED_STAGE}/release-${RELEASE_ID}.json" "${TARGET_BACKEND}/.release-manifest.json"
cp -f "${TRUSTED_STAGE}/release-${RELEASE_ID}.json" "${TARGET_FRONTEND}/.release-manifest.json"

chmod -R a+rX "$TARGET_BACKEND" "$TARGET_FRONTEND"

# 7. Link preserved production assets (never copying .env contents)
ln -sfn "$BACKEND_ENV" "${TARGET_BACKEND}/.env"
ln -sfn "$SHARED_MEDIA" "${TARGET_BACKEND}/media"

# 8. Preflight & static asset collection in staged release directory
run_backend_preflight "$TARGET_BACKEND"

(
  set -a
  # shellcheck disable=SC1090
  source "$BACKEND_ENV"
  set +a
  cd "$TARGET_BACKEND"
  echo "[deploy] Collecting static assets cleanly inside release directory..."
  "${BACKEND_VENV}/bin/python" manage.py collectstatic --noinput >/dev/null
)

chmod -R a+rX "${TARGET_BACKEND}/staticfiles" 2>/dev/null || true

SVC_USER="$(systemctl show "$SERVICE_NAME" -p User --value 2>/dev/null | tr -d '\r\n' || true)"
SVC_GROUP="$(systemctl show "$SERVICE_NAME" -p Group --value 2>/dev/null | tr -d '\r\n' || true)"
if [[ -n "$SVC_USER" && "$SVC_USER" != "root" && "$SVC_USER" != "[not set]" ]] && id "$SVC_USER" >/dev/null 2>&1; then
  chown -R "${SVC_USER}:${SVC_GROUP:-$SVC_USER}" "${TARGET_BACKEND}/staticfiles" 2>/dev/null || true
fi

# Generate candidate drop-in preserving all original Gunicorn args & validate with systemd-analyze BEFORE live activation
mkdir -p "$DROPIN_DIR"
TMP_DROPIN="$(mktemp "${DROPIN_DIR}/.release.conf.XXXXXX")"
CAPTURED_BASELINE_EXEC="$(prepare_and_verify_systemd_dropin "$TARGET_BACKEND" "$TMP_DROPIN")"
chmod 0644 "$TMP_DROPIN"
if [[ ! -f "$BASELINE_EXECSTART_FILE" && -n "$CAPTURED_BASELINE_EXEC" ]]; then
  printf '%s\n' "$CAPTURED_BASELINE_EXEC" > "$BASELINE_EXECSTART_FILE"
  chmod 0600 "$BASELINE_EXECSTART_FILE"
fi

atomic_symlink() {
  local target="$1"
  local link_path="$2"
  [[ -d "$target" && ! -L "$target" ]] || {
    echo "[DEPLOY ERROR] Refusing symlink to non-directory or symlink target: $target" >&2
    return 1
  }
  local tmp_link="${link_path}.next.$$"
  ln -sfn "$target" "$tmp_link"
  if ! mv -Tf "$tmp_link" "$link_path"; then
    rm -f "$tmp_link"
    return 1
  fi
}

# 9. Live activation begins — automatic rollback armed from here forward
echo "[deploy] Installing validated systemd drop-in override atomically for ${RELEASE_ID}..."
LIVE_MUTATED=1
mv -f "$TMP_DROPIN" "$DROPIN_PATH"
TMP_DROPIN=""

atomic_symlink "$TARGET_BACKEND" "${APP_ROOT}/backend/current"

echo "[deploy] Reloading systemd and restarting ${SERVICE_NAME}..."
systemctl daemon-reload
systemctl restart "$SERVICE_NAME"

# 10. Verify backend service state & local health endpoint on port 8000
echo "[deploy] Waiting for backend health check (${LOCAL_HEALTH_URL})..."
BACKEND_OK=0
for attempt in $(seq 1 15); do
  if systemctl is-active --quiet "$SERVICE_NAME" && curl -fsS -m 5 "$LOCAL_HEALTH_URL" | grep -Eq '"status"[[:space:]]*:[[:space:]]*"ok"'; then
    BACKEND_OK=1
    echo "[deploy] Backend healthy on port 8000 (attempt ${attempt})."
    break
  fi
  sleep 1
done
[[ "$BACKEND_OK" -eq 1 ]] || { echo "[DEPLOY ERROR] Backend failed health check on port 8000." >&2; exit 1; }

curl -fsS -m 5 "$LOCAL_API_CHECK_URL" >/dev/null || { echo "[DEPLOY ERROR] Local API smoke check failed: ${LOCAL_API_CHECK_URL}" >&2; exit 1; }

if systemctl is-active --quiet kdr-mail-worker.service; then
  echo "[deploy] Restarting kdr-mail-worker.service..."
  systemctl restart kdr-mail-worker.service
fi

# 11. Switch live kdr-admin dist symlink atomically
echo "[deploy] Switching live kdr-admin dist symlink -> ${TARGET_FRONTEND}..."
atomic_symlink "$TARGET_FRONTEND" "${APP_ROOT}/kdr-admin/dist"

# 12. Public HTTPS admin smoke tests
echo "[deploy] Running production admin smoke checks (${PUBLIC_BASE_URL})..."
for path in "/" "/robots.txt"; do
  url="${PUBLIC_BASE_URL}${path}"
  code="$(curl -sS -o /dev/null -w '%{http_code}' -m 10 "$url" || echo '000')"
  if [[ "$code" != "200" ]]; then
    echo "[DEPLOY ERROR] Production smoke test failed for ${url} (HTTP ${code})" >&2
    exit 1
  fi
  echo "  [OK] ${url} -> HTTP ${code}"
done

# Success: disarm rollback trap and remove incoming staging directory (keep immutable BACKUP_DIR)
LIVE_MUTATED=0
rm -rf "$INCOMING_STAGE"

echo "============================================================"
echo "[deploy] SUCCESS: Release ${RELEASE_ID} is live and verified."
echo "============================================================"
