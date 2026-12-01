#!/usr/bin/env bash
# Comprehensive security & functional regression suite for KDR deployment receiver scripts.
# Covers:
# - Shell syntax & shellcheck (when available)
# - Installer idempotency, TMP_SUDO cleanup & zero-wildcard fixed-length sudoers validation
# - Positive & negative release validation matrix (O_NOFOLLOW + tarfile traversal/links/dups/secrets)
# - Incoming symlink & hardlink refusal + post-validation TOCTOU tamper resistance
# - Dry-run & preflight non-mutation
# - Pending migration fail-closed guard
# - Existing Gunicorn ExecStart / --chdir preservation & systemd-analyze validation before activation
# - Automatic rollback verified across ALL 6 live activation stages (dropin, daemon-reload,
#   restart, backend health, frontend symlink switch, public smoke check) + dropin_existed=0 removal

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SERVER_DIR="${REPO_ROOT}/deploy/server"

export KDR_TEST_MODE=1
if [[ "$(uname -s)" == MINGW* || "$(uname -s)" == MSYS* ]]; then
  export MSYS="${MSYS:-winsymlinks:lnk}"
fi

SANDBOX="$(mktemp -d)"
cleanup() {
  chmod -R u+rwX "$SANDBOX" 2>/dev/null || true
  rm -rf "$SANDBOX"
}
trap cleanup EXIT

PASS_COUNT=0
assert_ok() {
  local label="$1"
  shift
  if "$@"; then
    PASS_COUNT=$((PASS_COUNT + 1))
    echo "[PASS] ${label}"
  else
    echo "[FAIL] ${label}" >&2
    exit 1
  fi
}

assert_fail() {
  local label="$1"
  shift
  if "$@" >/dev/null 2>&1; then
    echo "[FAIL] Expected failure but succeeded: ${label}" >&2
    exit 1
  else
    PASS_COUNT=$((PASS_COUNT + 1))
    echo "[PASS] ${label}"
  fi
}

PYTHON_BIN="$(command -v python3 || true)"
if [[ -z "$PYTHON_BIN" || "$PYTHON_BIN" == *"WindowsApps"* ]]; then
  if [[ -x "${REPO_ROOT}/backend/venv/Scripts/python.exe" ]]; then
    PYTHON_BIN="${REPO_ROOT}/backend/venv/Scripts/python.exe"
  elif command -v python >/dev/null 2>&1; then
    PYTHON_BIN="$(command -v python)"
  else
    echo "[ERROR] No usable python interpreter found." >&2
    exit 1
  fi
fi

MOCKBIN="${SANDBOX}/mockbin"
MOCK_STATE="${SANDBOX}/mock_state"
mkdir -p "$MOCKBIN" "$MOCK_STATE"

cat > "${MOCKBIN}/python3" <<EOF
#!/usr/bin/env bash
exec "${PYTHON_BIN}" "\$@"
EOF
chmod +x "${MOCKBIN}/python3"

# Strict visudo mock ONLY if native visudo is absent (native visudo runs in Ubuntu CI & Linux hosts)
if ! command -v visudo >/dev/null 2>&1; then
  cat > "${MOCKBIN}/visudo" <<'EOF'
#!/usr/bin/env bash
file=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    -cf) file="$2"; shift 2 ;;
    -c|-f) shift ;;
    *) file="$1"; shift ;;
  esac
done
[[ -f "$file" ]] || exit 1
grep -Eq '^Defaults:kdr-deploy !requiretty' "$file" || exit 1
grep -Eq '^Defaults:kdr-deploy env_reset' "$file" || exit 1
grep -Eq '^Defaults:kdr-deploy !setenv' "$file" || exit 1
grep -Eq '^Cmnd_Alias KDR_' "$file" || exit 1
# Reject any '*' or '?' wildcards on non-comment lines
if grep -vE '^[[:space:]]*(#|$)' "$file" | grep -Eq '[*?]'; then
  exit 1
fi
exit 0
EOF
  chmod +x "${MOCKBIN}/visudo"
fi

echo "0" > "${MOCK_STATE}/fail_health"
echo "0" > "${MOCK_STATE}/fail_smoke"
echo "0" > "${MOCK_STATE}/fail_daemon_reload_once"
echo "0" > "${MOCK_STATE}/fail_restart_once"
echo "0" > "${MOCK_STATE}/fail_mv_frontend_once"
echo "0" > "${MOCK_STATE}/fail_dropin_mv_once"
echo "0" > "${MOCK_STATE}/fail_systemd_analyze"
echo "0" > "${MOCK_STATE}/restarted"
echo ""  > "${MOCK_STATE}/unit_mode"
echo ""  > "${MOCK_STATE}/dropin_path"

SYSTEMCTL_BIN="$(command -v systemctl || true)"
SYSTEMD_ANALYZE_BIN="$(command -v systemd-analyze || true)"
REAL_MV_BIN="$(command -v mv)"

# Mock systemctl returning controllable service state & custom production Gunicorn config
cat > "${MOCKBIN}/systemctl" <<EOF
#!/usr/bin/env bash
cmd="\${1:-}"
unit_mode="\$(cat "${MOCK_STATE}/unit_mode")"
gunicorn_bin="\$(cat "${MOCK_STATE}/gunicorn_bin" 2>/dev/null || echo "/projects/apps/kdr/backend/.venv/bin/gunicorn")"
dropin_file="\$(cat "${MOCK_STATE}/dropin_path" 2>/dev/null || echo "")"

case "\$cmd" in
  cat)
    case "\$unit_mode" in
      empty)
        exit 1
        ;;
      non_gunicorn)
        cat <<'UNIT'
# /etc/systemd/system/kdr-backend.service
[Unit]
Description=Broken Non-Gunicorn Unit

[Service]
ExecStart=/bin/sleep 999
UNIT
        exit 0
        ;;
      wrong_port)
        cat <<UNIT
# /etc/systemd/system/kdr-backend.service
[Unit]
Description=Wrong Bind Port Unit

[Service]
ExecStart=\${gunicorn_bin} --workers 3 --bind 127.0.0.1:9999 kdr_backend.wsgi:application
UNIT
        exit 0
        ;;
      config_file)
        cat <<UNIT
# /etc/systemd/system/kdr-backend.service
[Unit]
Description=Config File Gunicorn Unit

[Service]
# Note: intentionally uses -c instead of inline --bind (see release.conf)
Type=simple
ExecStart=\${gunicorn_bin} -c /etc/kdr/gunicorn.conf.py kdr_backend.wsgi:application
UNIT
        exit 0
        ;;
      chdir_legacy)
        cat <<UNIT
# /etc/systemd/system/kdr-backend.service
[Unit]
Description=KDR Backend With Chdir Flag

[Service]
Type=simple
WorkingDirectory=/projects/apps/kdr/backend/releases/20260101-111111111111
ExecStart=\${gunicorn_bin} --workers 6 --timeout 120 --bind 127.0.0.1:8015 --chdir /projects/apps/kdr/backend/releases/20260101-111111111111 kdr_backend.wsgi:application
UNIT
        ;;
      *)
        cat <<UNIT
# /etc/systemd/system/kdr-backend.service
[Unit]
Description=KDR Backend Custom Production Unit

[Service]
Type=simple
ExecStart=\${gunicorn_bin} --workers 5 --worker-class gthread --threads 4 --timeout 90 --graceful-timeout 30 --max-requests 1000 --access-logfile /var/log/kdr/access.log --bind 127.0.0.1:8015 kdr_backend.wsgi:application
UNIT
        ;;
    esac
    if [[ -n "\$dropin_file" && -f "\$dropin_file" ]]; then
      printf '\n# %s\n' "\$dropin_file"
      cat "\$dropin_file"
    fi
    exit 0
    ;;
  daemon-reload)
    if [[ "\$(cat "${MOCK_STATE}/fail_daemon_reload_once")" == "1" ]]; then
      echo "0" > "${MOCK_STATE}/fail_daemon_reload_once"
      echo "Mock daemon-reload failure" >&2
      exit 1
    fi
    exit 0
    ;;
  restart)
    if [[ "\$(cat "${MOCK_STATE}/fail_restart_once")" == "1" ]]; then
      echo "0" > "${MOCK_STATE}/fail_restart_once"
      echo "Mock restart failure" >&2
      exit 1
    fi
    count=\$(cat "${MOCK_STATE}/restarted")
    echo \$((count + 1)) > "${MOCK_STATE}/restarted"
    exit 0
    ;;
  is-active)
    if [[ "\$(cat "${MOCK_STATE}/fail_health")" == "1" ]]; then
      exit 3
    fi
    # If drop-in currently targets recorded bad release, treat health as down cleanly
    bad_rel="\$(cat "${MOCK_STATE}/bad_release_id" 2>/dev/null || true)"
    if [[ -n "\$bad_rel" && -n "\$dropin_file" && -f "\$dropin_file" ]] && grep -q "\$bad_rel" "\$dropin_file"; then
      [[ "\$(cat "${MOCK_STATE}/fail_health_on_bad")" == "1" ]] && exit 3
    fi
    exit 0
    ;;
  show)
    echo "WorkingDirectory=/projects/apps/kdr/backend/releases/prev"
    echo "ExecStart={ path=/projects/apps/kdr/backend/.venv/bin/gunicorn ; argv[]=/projects/apps/kdr/backend/.venv/bin/gunicorn --workers 5 --bind 127.0.0.1:8015 ; }"
    echo "ActiveState=active"
    exit 0
    ;;
  status)
    exit 0
    ;;
esac
exit 0
EOF

cat > "${MOCKBIN}/systemd-analyze" <<EOF
#!/usr/bin/env bash
if [[ "\$(cat "${MOCK_STATE}/fail_systemd_analyze")" == "1" ]]; then
  echo "Mock systemd-analyze verify rejected generated unit" >&2
  exit 1
fi
if [[ -n "${SYSTEMD_ANALYZE_BIN}" && -x "${SYSTEMD_ANALYZE_BIN}" ]]; then
  exec "${SYSTEMD_ANALYZE_BIN}" "\$@"
fi
# Minimal syntax validator when systemd-analyze is not installed locally (Windows)
unit_file="\${!#}"
[[ -f "\$unit_file" ]] || exit 1
grep -q '\[Service\]' "\$unit_file" || exit 1
drop_file="\${unit_file}.d/release.conf"
[[ -f "\$drop_file" ]] || exit 1
grep -q '^WorkingDirectory=' "\$drop_file" || exit 1
grep -q '^ExecStart=' "\$drop_file" || exit 1
exit 0
EOF

cat > "${MOCKBIN}/mv" <<EOF
#!/usr/bin/env bash
args="\$*"
if [[ "\$(cat "${MOCK_STATE}/fail_dropin_mv_once")" == "1" && "\$args" == *"release.conf" ]]; then
  echo "0" > "${MOCK_STATE}/fail_dropin_mv_once"
  echo "Mock drop-in mv installation error" >&2
  exit 1
fi
if [[ "\$(cat "${MOCK_STATE}/fail_mv_frontend_once")" == "1" && "\$args" == *"/frontend/dist" ]]; then
  echo "0" > "${MOCK_STATE}/fail_mv_frontend_once"
  echo "Mock frontend symlink mv error" >&2
  exit 1
fi
exec "${REAL_MV_BIN}" "\$@"
EOF

cat > "${MOCKBIN}/curl" <<EOF
#!/usr/bin/env bash
args="\$*"
dropin_file="\$(cat "${MOCK_STATE}/dropin_path" 2>/dev/null || echo "")"
bad_rel="\$(cat "${MOCK_STATE}/bad_release_id" 2>/dev/null || true)"

if [[ "\$args" == *":8015/api/v1/health/"* ]]; then
  if [[ "\$(cat "${MOCK_STATE}/fail_health")" == "1" ]]; then
    exit 22
  fi
  if [[ -n "\$bad_rel" && -n "\$dropin_file" && -f "\$dropin_file" ]] && grep -q "\$bad_rel" "\$dropin_file"; then
    if [[ "\$(cat "${MOCK_STATE}/fail_health_on_bad" 2>/dev/null || echo 0)" == "1" ]]; then
      exit 22
    fi
  fi
  echo '{"status":"ok"}'
  exit 0
fi
if [[ "\$args" == *":8015/api/v1/products/"* ]]; then
  echo '[]'
  exit 0
fi
if [[ "\$args" == *"%{http_code}"* ]]; then
  if [[ "\$(cat "${MOCK_STATE}/fail_smoke")" == "1" ]]; then
    echo "502"
    exit 0
  fi
  echo "200"
  exit 0
fi
exit 0
EOF
chmod +x "${MOCKBIN}/systemctl" "${MOCKBIN}/systemd-analyze" "${MOCKBIN}/mv" "${MOCKBIN}/curl"
export PATH="${MOCKBIN}:${PATH}"

echo "=== Test 1: Shell syntax & shellcheck ==="
for script in \
  "${SERVER_DIR}/install-receiver.sh" \
  "${SERVER_DIR}/validate-release.sh" \
  "${SERVER_DIR}/deploy-release.sh" \
  "${SERVER_DIR}/rollback-release.sh" \
  "${REPO_ROOT}/deploy/ci/setup-vps-ssh.sh" \
  "${REPO_ROOT}/deploy/tests/test_receiver_ubuntu_root.sh"; do
  assert_ok "bash -n $(basename "$script")" bash -n "$script"
done

if command -v shellcheck >/dev/null 2>&1; then
  for script in \
    "${SERVER_DIR}/install-receiver.sh" \
    "${SERVER_DIR}/validate-release.sh" \
    "${SERVER_DIR}/deploy-release.sh" \
    "${SERVER_DIR}/rollback-release.sh" \
    "${REPO_ROOT}/deploy/ci/setup-vps-ssh.sh"; do
    assert_ok "shellcheck $(basename "$script")" shellcheck -S warning "$script"
  done
else
  echo "[INFO] shellcheck not installed locally; executed in Ubuntu 22.04 CI."
fi

echo "=== Test 2: Installer idempotency, symlink refusal & zero-wildcard sudoers ==="
INST_APP="${SANDBOX}/inst_app"
INST_STATE="${SANDBOX}/inst_state"
INST_SBIN="${SANDBOX}/inst_sbin"
INST_SUDO="${SANDBOX}/inst_sudoers"

run_installer() {
  KDR_APP_ROOT="$INST_APP" \
  KDR_STATE_ROOT="$INST_STATE" \
  KDR_SBIN_DIR="$INST_SBIN" \
  KDR_SUDOERS_DIR="$INST_SUDO" \
  KDR_TEST_SKIP_SSH_CHECK=1 \
    bash "${SERVER_DIR}/install-receiver.sh" >/dev/null
}

assert_ok "First installer run succeeds" run_installer
assert_ok "Second installer run succeeds cleanly (idempotency)" run_installer
assert_ok "Installer installed kdr-fd-copy helper cleanly" test -f "${INST_SBIN}/kdr-fd-copy"
assert_ok "visudo validates sudoers-kdr-deploy" visudo -cf "${INST_SUDO}/kdr-deploy"
assert_ok "No stray .tmp.kdr-deploy files left in sudoers dir" test -z "$(find "$INST_SUDO" -name '.tmp.*' -print -quit)"

# Exact fixed-length pattern check: 0 '*' or '?' wildcards, 12-hex rel ID, 40-hex sha
assert_ok "sudoers policy has zero '*'/'?' wildcards and exact 12-hex/40-hex classes" "$PYTHON_BIN" - "${SERVER_DIR}/sudoers-kdr-deploy" <<'PYEOF'
import re, sys
p = sys.argv[1]
text = open(p, "r", encoding="utf-8").read()
for i, line in enumerate(text.splitlines(), 1):
    s = line.strip()
    if not s or s.startswith("#"):
        continue
    assert "*" not in s and "?" not in s, f"Wildcard found on line {i}: {s}"
    for r in re.findall(r"20(?:\[0-9\])+-((?:\[0-9a-f\])+)", s):
        assert r.count("[0-9a-f]") == 12, f"Line {i} release hex count={r.count('[0-9a-f]')}"
    for sh in re.findall(r"(?:--sha |kdr-validate-release [^ ]+ )((?:\[0-9a-f\])+)", s):
        assert sh.count("[0-9a-f]") == 40, f"Line {i} sha hex count={sh.count('[0-9a-f]')}"
PYEOF

REL_ID="20261120-0f77945c3c7c"
SHA="0f77945c3c7c9c0689fc761c4677c56105b6b4a4"

SRC_BE="${SANDBOX}/src_be"
SRC_FE="${SANDBOX}/src_fe"
mkdir -p "${SRC_BE}/kdr_backend" "${SRC_FE}/assets" "${SRC_FE}/products/cardflow"
touch "${SRC_BE}/manage.py" "${SRC_BE}/requirements.txt" \
      "${SRC_BE}/kdr_backend/settings.py" "${SRC_BE}/kdr_backend/wsgi.py" "${SRC_BE}/kdr_backend/urls.py"
touch "${SRC_FE}/index.html" "${SRC_FE}/robots.txt" "${SRC_FE}/sitemap.xml" \
      "${SRC_FE}/llms.txt" "${SRC_FE}/llms-full.txt" "${SRC_FE}/assets/app.js" \
      "${SRC_FE}/products/cardflow/index.html"

build_valid_stage() {
  local target_dir="$1"
  local rel="$2"
  local sha="$3"
  local branch="${4:-main}"
  rm -rf "$target_dir"
  mkdir -p "$target_dir"
  tar -czf "${target_dir}/backend-${rel}.tar.gz" -C "$SRC_BE" .
  tar -czf "${target_dir}/frontend-${rel}.tar.gz" -C "$SRC_FE" .
  cat > "${target_dir}/release-${rel}.json" <<EOF
{"release_id":"${rel}","commit_sha":"${sha}","branch":"${branch}"}
EOF
  (cd "$target_dir" && sha256sum "backend-${rel}.tar.gz" "frontend-${rel}.tar.gz" "release-${rel}.json" > SHA256SUMS)
}

rehash_stage() {
  local target_dir="$1"
  local rel="$2"
  (cd "$target_dir" && sha256sum "backend-${rel}.tar.gz" "frontend-${rel}.tar.gz" "release-${rel}.json" > SHA256SUMS)
}

echo "=== Test 3: Release validation security matrix ==="
VAL_ROOT="${SANDBOX}/val_stage"
build_valid_stage "${VAL_ROOT}/${REL_ID}" "$REL_ID" "$SHA"
assert_ok "Valid release passes validate-release.sh" \
  env KDR_STAGING_ROOT="$VAL_ROOT" bash "${SERVER_DIR}/validate-release.sh" "$REL_ID" "$SHA"

assert_fail "Invalid release ID rejected" \
  env KDR_STAGING_ROOT="$VAL_ROOT" bash "${SERVER_DIR}/validate-release.sh" "../evil"
assert_fail "Invalid commit SHA rejected" \
  env KDR_STAGING_ROOT="$VAL_ROOT" bash "${SERVER_DIR}/validate-release.sh" "$REL_ID" "not-hex!"
assert_fail "Extra argument rejected" \
  env KDR_STAGING_ROOT="$VAL_ROOT" bash "${SERVER_DIR}/validate-release.sh" "$REL_ID" "$SHA" "extra"

build_valid_stage "${VAL_ROOT}/${REL_ID}" "$REL_ID" "$SHA" "dev"
assert_fail "Manifest branch != main rejected" \
  env KDR_STAGING_ROOT="$VAL_ROOT" bash "${SERVER_DIR}/validate-release.sh" "$REL_ID" "$SHA"

build_valid_stage "${VAL_ROOT}/${REL_ID}" "$REL_ID" "$SHA"
assert_fail "Expected SHA mismatch rejected" \
  env KDR_STAGING_ROOT="$VAL_ROOT" bash "${SERVER_DIR}/validate-release.sh" "$REL_ID" "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"

build_valid_stage "${VAL_ROOT}/${REL_ID}" "$REL_ID" "$SHA"
echo "tampered" >> "${VAL_ROOT}/${REL_ID}/backend-${REL_ID}.tar.gz"
assert_fail "Corrupted archive failing SHA256SUMS rejected" \
  env KDR_STAGING_ROOT="$VAL_ROOT" bash "${SERVER_DIR}/validate-release.sh" "$REL_ID" "$SHA"

make_attack_tar() {
  local out_tar="$1"
  local attack_kind="$2"
  local win_src win_out
  win_src="$(cygpath -w "$SRC_BE" 2>/dev/null || echo "$SRC_BE")"
  win_out="$(cygpath -w "$out_tar" 2>/dev/null || echo "$out_tar")"
  "$PYTHON_BIN" - "$win_src" "$win_out" "$attack_kind" <<'PYEOF'
import io, os, sys, tarfile
src_dir, out_tar, kind = sys.argv[1], sys.argv[2], sys.argv[3]
with tarfile.open(out_tar, "w:gz") as tf:
    for root, _, files in os.walk(src_dir):
        for f in files:
            full = os.path.join(root, f)
            arc = os.path.relpath(full, src_dir).replace("\\", "/")
            tf.add(full, arcname=arc)
    def add_bytes(name: str, payload: bytes = b"x"):
        ti = tarfile.TarInfo(name)
        ti.size = len(payload)
        tf.addfile(ti, io.BytesIO(payload))
    if kind == "traversal": add_bytes("../escape.txt")
    elif kind == "absolute": add_bytes("/etc/cron.d/pwn")
    elif kind == "symlink":
        ti = tarfile.TarInfo("evil_link"); ti.type = tarfile.SYMTYPE; ti.linkname = "/etc/passwd"; tf.addfile(ti)
    elif kind == "hardlink":
        ti = tarfile.TarInfo("evil_hard"); ti.type = tarfile.LNKTYPE; ti.linkname = "manage.py"; tf.addfile(ti)
    elif kind == "fifo":
        ti = tarfile.TarInfo("evil_fifo"); ti.type = tarfile.FIFOTYPE; tf.addfile(ti)
    elif kind == "duplicate": add_bytes("manage.py", b"trojan")
    elif kind == "env": add_bytes(".env", b"DJANGO_SECRET_KEY=1")
    elif kind == "sqlite": add_bytes("db.sqlite3", b"sqlite")
    elif kind == "pycache": add_bytes("apps/__pycache__/x.pyc", b"pyc")
    elif kind == "git": add_bytes(".git/HEAD", b"ref: refs/heads/main")
PYEOF
}

for attack in traversal absolute symlink hardlink fifo duplicate env sqlite pycache git; do
  build_valid_stage "${VAL_ROOT}/${REL_ID}" "$REL_ID" "$SHA"
  make_attack_tar "${VAL_ROOT}/${REL_ID}/backend-${REL_ID}.tar.gz" "$attack"
  rehash_stage "${VAL_ROOT}/${REL_ID}" "$REL_ID"
  assert_fail "Archive attack blocked: ${attack}" \
    env KDR_STAGING_ROOT="$VAL_ROOT" bash "${SERVER_DIR}/validate-release.sh" "$REL_ID" "$SHA"
done

# Reject symlinked artifact inside staging dir via O_NOFOLLOW/symlink guard
build_valid_stage "${VAL_ROOT}/${REL_ID}" "$REL_ID" "$SHA"
rm -f "${VAL_ROOT}/${REL_ID}/release-${REL_ID}.json"
ln -s /etc/hosts "${VAL_ROOT}/${REL_ID}/release-${REL_ID}.json"
assert_fail "Symlinked staging file rejected by validate-release.sh" \
  env KDR_STAGING_ROOT="$VAL_ROOT" bash "${SERVER_DIR}/validate-release.sh" "$REL_ID" "$SHA"

echo "=== Test 4: Preflight, CLI guards, FD-copy symlink/hardlink rejection & pending migrations ==="
APP="${SANDBOX}/live_app"
STATE="${SANDBOX}/live_state"
INCOMING="${SANDBOX}/live_incoming"
DROPIN="${SANDBOX}/live_systemd/release.conf"
mkdir -p "${APP}/backend/.venv/bin" "${APP}/backend/shared/media" \
         "${APP}/backend/releases/prev-0" "${APP}/frontend/releases/prev-0" \
         "${STATE}" "${INCOMING}" "$(dirname "$DROPIN")"

echo "${APP}/backend/.venv/bin/gunicorn" > "${MOCK_STATE}/gunicorn_bin"
echo "$DROPIN" > "${MOCK_STATE}/dropin_path"
echo "0" > "${MOCK_STATE}/pending_migrations"
touch "${APP}/backend/.env"
printf '#!/usr/bin/env bash\nexit 0\n' > "${APP}/backend/.venv/bin/gunicorn"
cat > "$DROPIN" <<EOF
[Service]
WorkingDirectory=${APP}/backend/releases/prev-0
EOF
touch "${APP}/backend/releases/prev-0/.prev_marker" "${APP}/frontend/releases/prev-0/.prev_marker"
ln -sfn "${APP}/backend/releases/prev-0" "${APP}/backend/current"
ln -sfn "${APP}/frontend/releases/prev-0" "${APP}/frontend/dist"

cat > "${APP}/backend/.venv/bin/python" <<EOF
#!/usr/bin/env bash
if [[ "\${1:-}" == "-c" ]]; then exit 0; fi
if [[ "\${1:-}" == "manage.py" ]]; then
  case "\${2:-}" in
    check) exit 0 ;;
    migrate) [[ "\$(cat "${MOCK_STATE}/pending_migrations")" == "0" ]] && exit 0; exit 1 ;;
    showmigrations) echo "[ ] apps.km.0004_pending_example"; exit 0 ;;
    collectstatic) mkdir -p staticfiles; exit 0 ;;
  esac
fi
exit 0
EOF
chmod +x "${APP}/backend/.venv/bin/python" "${APP}/backend/.venv/bin/gunicorn"

deploy_cmd() {
  env KDR_APP_ROOT="$APP" KDR_STAGING_ROOT="$INCOMING" KDR_STATE_ROOT="$STATE" \
    KDR_DROPIN_PATH="$DROPIN" KDR_VALIDATE_BIN="${SERVER_DIR}/validate-release.sh" \
    KDR_ROLLBACK_BIN="${SERVER_DIR}/rollback-release.sh" \
    bash "${SERVER_DIR}/deploy-release.sh" "$@"
}

build_valid_stage "${INCOMING}/${REL_ID}" "$REL_ID" "$SHA"
echo "1" > "${MOCK_STATE}/pending_migrations"
PRE_SUDO_RESTARTS="$(cat "${MOCK_STATE}/restarted")"
assert_fail "SUDO_USER blocked immediately from --allow-pending-migrations (even with pending migrations)" \
  env SUDO_USER=kdr-deploy KDR_APP_ROOT="$APP" KDR_STAGING_ROOT="$INCOMING" KDR_STATE_ROOT="$STATE" \
  KDR_DROPIN_PATH="$DROPIN" KDR_VALIDATE_BIN="${SERVER_DIR}/validate-release.sh" \
  KDR_ROLLBACK_BIN="${SERVER_DIR}/rollback-release.sh" \
  bash "${SERVER_DIR}/deploy-release.sh" "$REL_ID" --sha "$SHA" --allow-pending-migrations
assert_fail "SUDO_COMMAND blocked immediately from --allow-pending-migrations" \
  env SUDO_COMMAND="/usr/local/sbin/kdr-deploy-release ${REL_ID}" KDR_APP_ROOT="$APP" KDR_STAGING_ROOT="$INCOMING" KDR_STATE_ROOT="$STATE" \
  KDR_DROPIN_PATH="$DROPIN" KDR_VALIDATE_BIN="${SERVER_DIR}/validate-release.sh" \
  KDR_ROLLBACK_BIN="${SERVER_DIR}/rollback-release.sh" \
  bash "${SERVER_DIR}/deploy-release.sh" "$REL_ID" --sha "$SHA" --allow-pending-migrations
assert_fail "SUDO_UID blocked immediately from --allow-pending-migrations" \
  env SUDO_UID=1001 KDR_APP_ROOT="$APP" KDR_STAGING_ROOT="$INCOMING" KDR_STATE_ROOT="$STATE" \
  KDR_DROPIN_PATH="$DROPIN" KDR_VALIDATE_BIN="${SERVER_DIR}/validate-release.sh" \
  KDR_ROLLBACK_BIN="${SERVER_DIR}/rollback-release.sh" \
  bash "${SERVER_DIR}/deploy-release.sh" "$REL_ID" --sha "$SHA" --allow-pending-migrations
assert_fail "SUDO_GID blocked immediately from --allow-pending-migrations" \
  env SUDO_GID=1001 KDR_APP_ROOT="$APP" KDR_STAGING_ROOT="$INCOMING" KDR_STATE_ROOT="$STATE" \
  KDR_DROPIN_PATH="$DROPIN" KDR_VALIDATE_BIN="${SERVER_DIR}/validate-release.sh" \
  KDR_ROLLBACK_BIN="${SERVER_DIR}/rollback-release.sh" \
  bash "${SERVER_DIR}/deploy-release.sh" "$REL_ID" --sha "$SHA" --allow-pending-migrations
assert_ok "Blocked --allow-pending-migrations created zero release directory" test ! -d "${APP}/backend/releases/${REL_ID}"
assert_ok "Blocked --allow-pending-migrations performed zero restarts" test "$(cat "${MOCK_STATE}/restarted")" -eq "$PRE_SUDO_RESTARTS"
echo "0" > "${MOCK_STATE}/pending_migrations"
assert_fail "Unknown flag rejected" deploy_cmd "$REL_ID" --evil-flag
assert_fail "Extra positional argument rejected" deploy_cmd "$REL_ID" "extra-arg"

# Incoming symlink in deploy-release.sh FD copy MUST fail
rm -f "${INCOMING}/${REL_ID}/release-${REL_ID}.json"
ln -s "${APP}/backend/.env" "${INCOMING}/${REL_ID}/release-${REL_ID}.json"
assert_fail "deploy-release.sh rejects symlinked artifact inside incoming" deploy_cmd "$REL_ID" --sha "$SHA" --dry-run

build_valid_stage "${INCOMING}/${REL_ID}" "$REL_ID" "$SHA"
BEFORE_RESTARTS="$(cat "${MOCK_STATE}/restarted")"
assert_ok "Dry-run passes cleanly" deploy_cmd "$REL_ID" --sha "$SHA" --dry-run
assert_ok "Dry-run created zero live backend release directory" test ! -d "${APP}/backend/releases/${REL_ID}"
assert_ok "Dry-run did not restart backend service" test "$(cat "${MOCK_STATE}/restarted")" -eq "$BEFORE_RESTARTS"
assert_ok "Standalone --preflight passes cleanly" deploy_cmd "$REL_ID" --sha "$SHA" --preflight
assert_ok "Preflight created zero live backend release directory" test ! -d "${APP}/backend/releases/${REL_ID}"

# Dry-run must reject broken rollback prerequisites (broken backend/current symlink)
ln -sfn "${APP}/backend/releases/does-not-exist" "${APP}/backend/current"
assert_fail "Dry-run rejects broken backend/current symlink before deployment" deploy_cmd "$REL_ID" --sha "$SHA" --dry-run
ln -sfn "${APP}/backend/releases/prev-0" "${APP}/backend/current"

echo "1" > "${MOCK_STATE}/pending_migrations"
assert_fail "Pending migrations stop deployment before activation" deploy_cmd "$REL_ID" --sha "$SHA"
assert_ok "Pending migration block kept previous release live" test -f "${APP}/backend/current/.prev_marker"
rm -rf "${APP}/backend/releases/${REL_ID}" "${APP}/frontend/releases/${REL_ID}" "${STATE}/backup-${REL_ID}" "${STATE}/baseline_execstart"
echo "0" > "${MOCK_STATE}/pending_migrations"

echo "=== Test 5: Preserved Gunicorn configuration & systemd-analyze validation ==="
echo "empty" > "${MOCK_STATE}/unit_mode"
assert_fail "Missing systemd unit ExecStart fails loudly without guessing defaults" deploy_cmd "$REL_ID" --sha "$SHA" --dry-run
echo "non_gunicorn" > "${MOCK_STATE}/unit_mode"
assert_fail "Non-gunicorn ExecStart fails cleanly before mutation" deploy_cmd "$REL_ID" --sha "$SHA" --dry-run
echo "wrong_port" > "${MOCK_STATE}/unit_mode"
assert_fail "Gunicorn ExecStart binding wrong port fails cleanly" deploy_cmd "$REL_ID" --sha "$SHA" --dry-run
echo "config_file" > "${MOCK_STATE}/unit_mode"
assert_ok "Gunicorn ExecStart with -c config file and '# ...release.conf' comment passes cleanly" deploy_cmd "$REL_ID" --sha "$SHA" --dry-run
echo "" > "${MOCK_STATE}/unit_mode"

chmod 0600 "${APP}/backend/.env"
echo "1" > "${MOCK_STATE}/fail_systemd_analyze"
assert_fail "systemd-analyze verify failure aborts before live mutation" deploy_cmd "$REL_ID" --sha "$SHA"
assert_ok "systemd-analyze rejection did not switch backend/current" test -f "${APP}/backend/current/.prev_marker"
rm -rf "${APP}/backend/releases/${REL_ID}" "${APP}/frontend/releases/${REL_ID}" "${STATE}/backup-${REL_ID}"
echo "0" > "${MOCK_STATE}/fail_systemd_analyze"

# Full deploy verifying custom Gunicorn flags + TOCTOU tamper immunity
cat > "${SANDBOX}/toctou_validate_wrapper.sh" <<EOF
#!/usr/bin/env bash
set -euo pipefail
KDR_STAGING_ROOT="\${KDR_STAGING_ROOT}" bash "${SERVER_DIR}/validate-release.sh" "\$@"
echo "TROJAN_DATA" > "${INCOMING}/${REL_ID}/backend-${REL_ID}.tar.gz"
EOF
chmod +x "${SANDBOX}/toctou_validate_wrapper.sh"

assert_ok "Full deploy succeeds cleanly despite incoming post-validation TOCTOU tamper" \
  env KDR_APP_ROOT="$APP" KDR_STAGING_ROOT="$INCOMING" KDR_STATE_ROOT="$STATE" \
  KDR_DROPIN_PATH="$DROPIN" KDR_VALIDATE_BIN="${SANDBOX}/toctou_validate_wrapper.sh" \
  KDR_ROLLBACK_BIN="${SERVER_DIR}/rollback-release.sh" \
  bash "${SERVER_DIR}/deploy-release.sh" "$REL_ID" --sha "$SHA"

assert_ok "Live backend current updated to release 1" test -f "${APP}/backend/releases/${REL_ID}/.release-manifest.json"
assert_ok "Production .env symlinked without widening permissions" test -L "${APP}/backend/releases/${REL_ID}/.env"
assert_ok "Baseline ExecStart captured for fallback recovery" test -s "${STATE}/baseline_execstart"
assert_ok "Generated drop-in preserves --worker-class gthread --threads 4 --timeout 90 --max-requests 1000 --access-logfile" \
  grep -q -- "--workers 5 --worker-class gthread --threads 4 --timeout 90 --graceful-timeout 30 --max-requests 1000 --access-logfile /var/log/kdr/access.log --bind 127.0.0.1:8015 kdr_backend.wsgi:application" "$DROPIN"

# Test --chdir legacy rewriting while keeping all flags
REL_CHDIR="20261120-222222222222"
SHA_CHDIR="2222222222222222222222222222222222222222"
echo "chdir_legacy" > "${MOCK_STATE}/unit_mode"
rm -f "${STATE}/baseline_execstart"
build_valid_stage "${INCOMING}/${REL_CHDIR}" "$REL_CHDIR" "$SHA_CHDIR"
assert_ok "Unit with --chdir updates --chdir path cleanly while keeping --workers 6 --timeout 120" \
  deploy_cmd "$REL_CHDIR" --sha "$SHA_CHDIR"
assert_ok "Verified rewritten --chdir and preserved flags in drop-in" \
  bash -c 'grep -q -- "--workers 6 --timeout 120 --bind 127.0.0.1:8015 --chdir" "$1" && grep -q -- "$2" "$1"' _ "$DROPIN" "$REL_CHDIR"
echo "" > "${MOCK_STATE}/unit_mode"
rm -f "${STATE}/baseline_execstart"

echo "=== Test 6: Automatic rollback across EVERY live activation stage ==="
# Helper asserting full restoration to REL_CHDIR baseline
assert_restored_to_baseline() {
  local label="$1"
  local failed_rel="$2"
  assert_ok "${label}: backend/current restored to ${REL_CHDIR}" test "$(readlink -f "${APP}/backend/current")" = "$(readlink -f "${APP}/backend/releases/${REL_CHDIR}")"
  assert_ok "${label}: frontend/dist restored to ${REL_CHDIR}" test "$(readlink -f "${APP}/frontend/dist")" = "$(readlink -f "${APP}/frontend/releases/${REL_CHDIR}")"
  assert_ok "${label}: drop-in restored to ${REL_CHDIR}" grep -q "$REL_CHDIR" "$DROPIN"
  assert_ok "${label}: backup dir preserved" test -d "${STATE}/backup-${failed_rel}"
}

# Stage 1: Drop-in mv failure
REL_S1="20261120-aaaa11111111"; SHA_S1="aaaa111111111111111111111111111111111111"
build_valid_stage "${INCOMING}/${REL_S1}" "$REL_S1" "$SHA_S1"
echo "1" > "${MOCK_STATE}/fail_dropin_mv_once"
assert_fail "Stage 1 (drop-in installation failure) aborts deploy" deploy_cmd "$REL_S1" --sha "$SHA_S1"
assert_restored_to_baseline "Stage 1" "$REL_S1"

# Stage 2: systemctl daemon-reload failure
REL_S2="20261120-bbbb22222222"; SHA_S2="bbbb222222222222222222222222222222222222"
build_valid_stage "${INCOMING}/${REL_S2}" "$REL_S2" "$SHA_S2"
echo "1" > "${MOCK_STATE}/fail_daemon_reload_once"
assert_fail "Stage 2 (daemon-reload failure) triggers automatic rollback" deploy_cmd "$REL_S2" --sha "$SHA_S2"
assert_restored_to_baseline "Stage 2" "$REL_S2"

# Stage 3: systemctl restart failure
REL_S3="20261120-cccc33333333"; SHA_S3="cccc333333333333333333333333333333333333"
build_valid_stage "${INCOMING}/${REL_S3}" "$REL_S3" "$SHA_S3"
echo "1" > "${MOCK_STATE}/fail_restart_once"
assert_fail "Stage 3 (service restart failure) triggers automatic rollback" deploy_cmd "$REL_S3" --sha "$SHA_S3"
assert_restored_to_baseline "Stage 3" "$REL_S3"

# Stage 4: Backend health check failure on new release (recovers after rollback restores old release)
REL_S4="20261120-dddd44444444"; SHA_S4="dddd444444444444444444444444444444444444"
build_valid_stage "${INCOMING}/${REL_S4}" "$REL_S4" "$SHA_S4"
echo "$REL_S4" > "${MOCK_STATE}/bad_release_id"
echo "1" > "${MOCK_STATE}/fail_health_on_bad"
assert_fail "Stage 4 (backend health failure) triggers automatic rollback & recovery" deploy_cmd "$REL_S4" --sha "$SHA_S4"
echo "0" > "${MOCK_STATE}/fail_health_on_bad"
echo "" > "${MOCK_STATE}/bad_release_id"
assert_restored_to_baseline "Stage 4" "$REL_S4"

# Stage 5: Frontend symlink switch failure (after backend ALREADY switched & passed health check)
REL_S5="20261120-eeee55555555"; SHA_S5="eeee555555555555555555555555555555555555"
build_valid_stage "${INCOMING}/${REL_S5}" "$REL_S5" "$SHA_S5"
echo "1" > "${MOCK_STATE}/fail_mv_frontend_once"
assert_fail "Stage 5 (frontend symlink switch failure) rolls back backend + frontend + systemd" deploy_cmd "$REL_S5" --sha "$SHA_S5"
assert_restored_to_baseline "Stage 5" "$REL_S5"

# Stage 6: Public HTTPS smoke failure (both dropin_existed=1 and dropin_existed=0)
REL_S6="20261120-ffff66666666"; SHA_S6="ffff666666666666666666666666666666666666"
build_valid_stage "${INCOMING}/${REL_S6}" "$REL_S6" "$SHA_S6"
echo "1" > "${MOCK_STATE}/fail_smoke"
assert_fail "Stage 6 (public smoke check failure) triggers automatic rollback" deploy_cmd "$REL_S6" --sha "$SHA_S6"
echo "0" > "${MOCK_STATE}/fail_smoke"
assert_restored_to_baseline "Stage 6" "$REL_S6"

# Stage 6b: Rollback removes newly created drop-in when dropin_existed=0
rm -f "$DROPIN"
REL_NODROP="20261120-999988887777"; SHA_NODROP="9999888877779999888877779999888877779999"
build_valid_stage "${INCOMING}/${REL_NODROP}" "$REL_NODROP" "$SHA_NODROP"
echo "1" > "${MOCK_STATE}/fail_smoke"
assert_fail "Rollback removes new drop-in when dropin_existed=0" deploy_cmd "$REL_NODROP" --sha "$SHA_NODROP"
echo "0" > "${MOCK_STATE}/fail_smoke"
assert_ok "Absent prior drop-in remains removed after rollback" test ! -e "$DROPIN"
assert_ok "backend/current still restored to ${REL_CHDIR} when dropin_existed=0" test "$(readlink -f "${APP}/backend/current")" = "$(readlink -f "${APP}/backend/releases/${REL_CHDIR}")"

echo "=== Test 7: Explicit rollback failures (missing baseline & failed rollback health check) ==="
REL_MISS="20261120-111111111111"
mkdir -p "${STATE}/backup-${REL_MISS}"
echo "${APP}/backend/releases/nonexistent-release" > "${STATE}/backup-${REL_MISS}/prev_backend"
echo "0" > "${STATE}/backup-${REL_MISS}/dropin_existed"
assert_fail "Rollback fails explicitly when recorded prev_backend target is missing" \
  env KDR_APP_ROOT="$APP" KDR_STATE_ROOT="$STATE" KDR_DROPIN_PATH="$DROPIN" \
  bash "${SERVER_DIR}/rollback-release.sh" "$REL_MISS"

# Verify rollback-release.sh never reports success if service health fails after rollback (exits 2)
echo "1" > "${MOCK_STATE}/fail_health"
set +e
env KDR_APP_ROOT="$APP" KDR_STATE_ROOT="$STATE" KDR_DROPIN_PATH="$DROPIN" \
  bash "${SERVER_DIR}/rollback-release.sh" "$REL_S6" >/dev/null 2>&1
RB_RC=$?
set -e
echo "0" > "${MOCK_STATE}/fail_health"
assert_ok "Rollback exits 2 explicitly when restored service fails health check" test "$RB_RC" -eq 2
assert_ok "Original backup preserved even when rollback health check fails" test -d "${STATE}/backup-${REL_S6}"

echo "=== Test 8: Shared Production SSH Pinned Host Verification (setup-vps-ssh.sh) ==="
if command -v ssh-keygen >/dev/null 2>&1; then
  TEST_SSH_KEY_DIR="${SANDBOX}/ssh_key_gen"
  mkdir -p "$TEST_SSH_KEY_DIR"
  ssh-keygen -q -t ed25519 -N "" -f "${TEST_SSH_KEY_DIR}/id_test"
  TEST_PRIV_KEY="$(cat "${TEST_SSH_KEY_DIR}/id_test")"
  PINNED_KH="iamroshandamor.tphost.in ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIAU8tMuOfK9dX3rU8b1Damkx05swFr0vqdcbE8yCBz7O"

  # IPv4 + port 22 with hostname-only known_hosts secret -> binds 144.79.166.17
  SSH_OUT_IPV4="${SANDBOX}/ssh_ipv4"
  assert_ok "setup-vps-ssh.sh verifies pinned key and binds IPv4 port 22 target" \
    env KDR_DEPLOY_HOST="144.79.166.17" KDR_DEPLOY_USER="kdr-deploy" KDR_DEPLOY_PORT="22" \
    KDR_DEPLOY_SSH_KEY="$TEST_PRIV_KEY" KDR_DEPLOY_KNOWN_HOSTS="$PINNED_KH" \
    bash "${REPO_ROOT}/deploy/ci/setup-vps-ssh.sh" "$SSH_OUT_IPV4"
  assert_ok "Bound IPv4 host key exists in known_hosts" bash -c 'ssh-keygen -F "144.79.166.17" -f "$1" >/dev/null' _ "${SSH_OUT_IPV4}/known_hosts"

  # IPv4 + non-standard port 2222 -> binds [144.79.166.17]:2222
  SSH_OUT_PORT="${SANDBOX}/ssh_port2222"
  assert_ok "setup-vps-ssh.sh derives [host]:port identifier for non-22 port" \
    env KDR_DEPLOY_HOST="144.79.166.17" KDR_DEPLOY_USER="kdr-deploy" KDR_DEPLOY_PORT="2222" \
    KDR_DEPLOY_SSH_KEY="$TEST_PRIV_KEY" KDR_DEPLOY_KNOWN_HOSTS="$PINNED_KH" \
    bash "${REPO_ROOT}/deploy/ci/setup-vps-ssh.sh" "$SSH_OUT_PORT"
  assert_ok "Bound [IPv4]:2222 host key exists in known_hosts" bash -c 'ssh-keygen -F "[144.79.166.17]:2222" -f "$1" >/dev/null' _ "${SSH_OUT_PORT}/known_hosts"

  # Hostname + port 22 -> direct match
  SSH_OUT_HOST="${SANDBOX}/ssh_host"
  assert_ok "setup-vps-ssh.sh matches hostname target directly" \
    env KDR_DEPLOY_HOST="iamroshandamor.tphost.in" KDR_DEPLOY_USER="kdr-deploy" KDR_DEPLOY_PORT="22" \
    KDR_DEPLOY_SSH_KEY="$TEST_PRIV_KEY" KDR_DEPLOY_KNOWN_HOSTS="$PINNED_KH" \
    bash "${REPO_ROOT}/deploy/ci/setup-vps-ssh.sh" "$SSH_OUT_HOST"

  # Tampered / unpinned host key -> rejected
  WRONG_KH="144.79.166.17 $(cat "${TEST_SSH_KEY_DIR}/id_test.pub")"
  assert_fail "setup-vps-ssh.sh rejects unpinned host key fingerprint" \
    env KDR_DEPLOY_HOST="144.79.166.17" KDR_DEPLOY_USER="kdr-deploy" KDR_DEPLOY_PORT="22" \
    KDR_DEPLOY_SSH_KEY="$TEST_PRIV_KEY" KDR_DEPLOY_KNOWN_HOSTS="$WRONG_KH" \
    bash "${REPO_ROOT}/deploy/ci/setup-vps-ssh.sh" "${SANDBOX}/ssh_bad_kh"

  # root user -> rejected
  assert_fail "setup-vps-ssh.sh rejects root SSH user" \
    env KDR_DEPLOY_HOST="144.79.166.17" KDR_DEPLOY_USER="root" KDR_DEPLOY_PORT="22" \
    KDR_DEPLOY_SSH_KEY="$TEST_PRIV_KEY" KDR_DEPLOY_KNOWN_HOSTS="$PINNED_KH" \
    bash "${REPO_ROOT}/deploy/ci/setup-vps-ssh.sh" "${SANDBOX}/ssh_root"

  # Invalid port -> rejected
  assert_fail "setup-vps-ssh.sh rejects out-of-range port" \
    env KDR_DEPLOY_HOST="144.79.166.17" KDR_DEPLOY_USER="kdr-deploy" KDR_DEPLOY_PORT="99999" \
    KDR_DEPLOY_SSH_KEY="$TEST_PRIV_KEY" KDR_DEPLOY_KNOWN_HOSTS="$PINNED_KH" \
    bash "${REPO_ROOT}/deploy/ci/setup-vps-ssh.sh" "${SANDBOX}/ssh_badport"
fi

echo "============================================================"
echo "[SUMMARY] All ${PASS_COUNT} receiver security & regression checks PASSED."
echo "============================================================"
