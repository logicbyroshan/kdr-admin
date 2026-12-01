#!/usr/bin/env bash
# Native Ubuntu 22.04 root-level security & preflight verification for KDR receiver scripts.
# Must be run as root on Ubuntu 22.04 (used in GitHub Actions CI and pre-install VPS audit).
#
# Does NOT mutate /projects/apps/kdr, production .env, production systemd services, or /etc/sudoers.d/kdr-deploy.
# Uses a temporary unprivileged CI account and /etc/sudoers.d/kdr-ci-verify (removed on EXIT)
# to exercise real kernel O_NOFOLLOW/fstat/fchown, real visudo -cf, real sudo argument enforcement,
# real GNU tar, and real systemd-analyze verify.

set -euo pipefail

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  echo "[ERROR] test_receiver_ubuntu_root.sh must run as root (e.g. sudo bash deploy/tests/test_receiver_ubuntu_root.sh)." >&2
  exit 1
fi

if [[ "$(uname -s)" != "Linux" ]]; then
  echo "[ERROR] This verification suite requires Linux (Ubuntu 22.04)." >&2
  exit 1
fi

for cmd in bash python3 tar visudo sudo systemctl systemd-analyze useradd userdel su; do
  command -v "$cmd" >/dev/null 2>&1 || { echo "[ERROR] Required native tool missing: $cmd" >&2; exit 1; }
done

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SERVER_DIR="${REPO_ROOT}/deploy/server"

CI_USER="kdr-ci-verify"
CI_SUDOERS="/etc/sudoers.d/kdr-ci-verify"
WORK="$(mktemp -d)"
PASS_COUNT=0

cleanup() {
  rm -f "$CI_SUDOERS"
  rm -rf "/usr/local/sbin/kdr-validate-release-ci" "/usr/local/sbin/kdr-deploy-release-ci" "/usr/local/sbin/kdr-rollback-release-ci" 2>/dev/null || true
  if id "$CI_USER" >/dev/null 2>&1; then
    userdel -r "$CI_USER" 2>/dev/null || userdel "$CI_USER" 2>/dev/null || true
  fi
  chmod -R u+rwX "$WORK" 2>/dev/null || true
  rm -rf "$WORK"
}
trap cleanup EXIT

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

echo "=== 1. Real visudo syntax verification on deploy/server/sudoers-kdr-deploy ==="
TMP_SUDO="${WORK}/sudoers-kdr-deploy"
install -o root -g root -m 0440 "${SERVER_DIR}/sudoers-kdr-deploy" "$TMP_SUDO"
assert_ok "Native visudo -cf validates sudoers-kdr-deploy cleanly" visudo -cf "$TMP_SUDO"

echo "=== 2. Real unprivileged sudo argument restriction tests on Ubuntu ==="
if ! id "$CI_USER" >/dev/null 2>&1; then
  useradd --system --create-home --shell /bin/bash "$CI_USER"
fi

# Create benign echo probe binaries in /usr/local/sbin (cleaned up in EXIT trap) so sudo tests exact arg matching
for probe in kdr-validate-release-ci kdr-deploy-release-ci kdr-rollback-release-ci; do
  cat > "/usr/local/sbin/${probe}" <<'EOF'
#!/usr/bin/env bash
echo "ALLOWED: $0 $*"
exit 0
EOF
  chown root:root "/usr/local/sbin/${probe}"
  chmod 0750 "/usr/local/sbin/${probe}"
done

sed \
  -e "s/^Defaults:kdr-deploy /Defaults:${CI_USER} /" \
  -e "s/^kdr-deploy ALL=/${CI_USER} ALL=/" \
  -e 's#/usr/local/sbin/kdr-validate-release #/usr/local/sbin/kdr-validate-release-ci #g' \
  -e 's#/usr/local/sbin/kdr-deploy-release #/usr/local/sbin/kdr-deploy-release-ci #g' \
  -e 's#/usr/local/sbin/kdr-rollback-release #/usr/local/sbin/kdr-rollback-release-ci #g' \
  "${SERVER_DIR}/sudoers-kdr-deploy" > "$CI_SUDOERS"
chown root:root "$CI_SUDOERS"
chmod 0440 "$CI_SUDOERS"
assert_ok "Native visudo -cf validates derived sudo policy" visudo -cf "$CI_SUDOERS"

VALID_REL="20261120-0f77945c3c7c"
VALID_SHA="0f77945c3c7c9c0689fc761c4677c56105b6b4a4"

run_as_ci() {
  su -s /bin/bash "$CI_USER" -c "$*"
}

# Positive sudo matches
assert_ok "sudo allows valid kdr-validate-release <REL>" \
  run_as_ci "sudo -n /usr/local/sbin/kdr-validate-release-ci ${VALID_REL}"
assert_ok "sudo allows valid kdr-deploy-release <REL> --sha <40-hex>" \
  run_as_ci "sudo -n /usr/local/sbin/kdr-deploy-release-ci ${VALID_REL} --sha ${VALID_SHA}"
assert_ok "sudo allows valid kdr-deploy-release <REL> --sha <40-hex> --dry-run" \
  run_as_ci "sudo -n /usr/local/sbin/kdr-deploy-release-ci ${VALID_REL} --sha ${VALID_SHA} --dry-run"
assert_ok "sudo allows valid kdr-deploy-release <REL> --sha <40-hex> --preflight" \
  run_as_ci "sudo -n /usr/local/sbin/kdr-deploy-release-ci ${VALID_REL} --sha ${VALID_SHA} --preflight"
assert_ok "sudo allows valid kdr-deploy-release <REL> --preflight" \
  run_as_ci "sudo -n /usr/local/sbin/kdr-deploy-release-ci ${VALID_REL} --preflight"
assert_ok "sudo allows valid kdr-rollback-release <REL>" \
  run_as_ci "sudo -n /usr/local/sbin/kdr-rollback-release-ci ${VALID_REL}"

# Negative sudo rejections (must be denied by sudoers BEFORE any binary executes)
assert_fail "sudo denies extra trailing argument after --sha <SHA>" \
  run_as_ci "sudo -n /usr/local/sbin/kdr-deploy-release-ci ${VALID_REL} --sha ${VALID_SHA} --extra"
assert_fail "sudo denies --allow-pending-migrations even with valid release and SHA" \
  run_as_ci "sudo -n /usr/local/sbin/kdr-deploy-release-ci ${VALID_REL} --sha ${VALID_SHA} --allow-pending-migrations"
assert_fail "sudo denies extra argument on kdr-validate-release" \
  run_as_ci "sudo -n /usr/local/sbin/kdr-validate-release-ci ${VALID_REL} /etc/passwd"
assert_fail "sudo denies extra argument on kdr-rollback-release" \
  run_as_ci "sudo -n /usr/local/sbin/kdr-rollback-release-ci ${VALID_REL} /tmp/pwn"
assert_fail "sudo denies uppercase hex in release ID" \
  run_as_ci "sudo -n /usr/local/sbin/kdr-deploy-release-ci 20261120-0F77945C3C7C --dry-run"
assert_fail "sudo denies invalid release ID (too short)" \
  run_as_ci "sudo -n /usr/local/sbin/kdr-deploy-release-ci 20261120-0f77 --sha ${VALID_SHA}"
assert_fail "sudo denies invalid release ID (traversal)" \
  run_as_ci "sudo -n /usr/local/sbin/kdr-validate-release-ci ../20261120-0f77945c3c7c"
assert_fail "sudo denies arbitrary file path argument" \
  run_as_ci "sudo -n /usr/local/sbin/kdr-deploy-release-ci /etc/shadow --dry-run"
assert_fail "sudo denies additional flag after --dry-run" \
  run_as_ci "sudo -n /usr/local/sbin/kdr-deploy-release-ci ${VALID_REL} --dry-run --verbose"
assert_fail "sudo denies arbitrary root command (id)" \
  run_as_ci "sudo -n id"
assert_fail "sudo denies arbitrary shell execution (/bin/sh -c id)" \
  run_as_ci "sudo -n /bin/sh -c id"
assert_fail "sudo denies unrestricted systemctl" \
  run_as_ci "sudo -n systemctl restart kdr-backend.service"
assert_fail "sudo denies arbitrary filesystem read (cat /etc/shadow)" \
  run_as_ci "sudo -n cat /etc/shadow"
assert_fail "sudo denies environment override escalation (!setenv)" \
  run_as_ci "sudo -n KDR_TEST_MODE=1 /usr/local/sbin/kdr-validate-release-ci ${VALID_REL}"

# Verify root deploy-release.sh rejects --allow-pending-migrations immediately whenever SUDO_USER is set
assert_fail "Root deploy-release.sh rejects --allow-pending-migrations when SUDO_USER is set" \
  env SUDO_USER=kdr-deploy bash "${SERVER_DIR}/deploy-release.sh" "$VALID_REL" --sha "$VALID_SHA" --allow-pending-migrations

echo "=== 3. Production fd_copy_release.py verification on Ubuntu (O_NOFOLLOW/fstat/fchown/GNU tar) ==="
FD_COPY="${SERVER_DIR}/fd_copy_release.py"
assert_ok "Shared production helper fd_copy_release.py compiles cleanly" python3 -m py_compile "$FD_COPY"

IN_ROOT="${WORK}/incoming"
TR_ROOT="${WORK}/trusted"
mkdir -p "${IN_ROOT}/${VALID_REL}" "${TR_ROOT}"
chown "${CI_USER}:${CI_USER}" "${IN_ROOT}" "${IN_ROOT}/${VALID_REL}"
chown root:root "${TR_ROOT}"
chmod 0750 "${IN_ROOT}" "${IN_ROOT}/${VALID_REL}"
chmod 0700 "${TR_ROOT}"

SRC_BE="${WORK}/src_be"
SRC_FE="${WORK}/src_fe"
mkdir -p "${SRC_BE}/kdr_backend" "${SRC_FE}/assets" "${SRC_FE}/products/cardflow"
touch "${SRC_BE}/manage.py" "${SRC_BE}/requirements.txt" \
      "${SRC_BE}/kdr_backend/settings.py" "${SRC_BE}/kdr_backend/wsgi.py" "${SRC_BE}/kdr_backend/urls.py"
touch "${SRC_FE}/index.html" "${SRC_FE}/robots.txt" "${SRC_FE}/sitemap.xml" \
      "${SRC_FE}/llms.txt" "${SRC_FE}/llms-full.txt" "${SRC_FE}/assets/app.js" \
      "${SRC_FE}/products/cardflow/index.html"

tar -czf "${IN_ROOT}/${VALID_REL}/backend-${VALID_REL}.tar.gz" -C "$SRC_BE" .
tar -czf "${IN_ROOT}/${VALID_REL}/frontend-${VALID_REL}.tar.gz" -C "$SRC_FE" .
cat > "${IN_ROOT}/${VALID_REL}/release-${VALID_REL}.json" <<EOF
{"release_id":"${VALID_REL}","commit_sha":"${VALID_SHA}","branch":"main"}
EOF
(cd "${IN_ROOT}/${VALID_REL}" && sha256sum "backend-${VALID_REL}.tar.gz" "frontend-${VALID_REL}.tar.gz" "release-${VALID_REL}.json" > SHA256SUMS)
chown -R "${CI_USER}:${CI_USER}" "${IN_ROOT}/${VALID_REL}"

# Reject invalid release ID traversal passed directly to helper
assert_fail "Production fd_copy_release.py rejects invalid/traversal release_id" \
  timeout 5 python3 "$FD_COPY" "$IN_ROOT" "../evil" "$TR_ROOT" 1

# Test incoming release directory symlink refusal (directory descriptor O_NOFOLLOW|O_DIRECTORY)
DIRSYM_REL="20261120-101010101010"
ln -s "${IN_ROOT}/${VALID_REL}" "${IN_ROOT}/${DIRSYM_REL}"
assert_fail "Production fd_copy_release.py rejects symlinked incoming release directory" \
  timeout 5 python3 "$FD_COPY" "$IN_ROOT" "$DIRSYM_REL" "$TR_ROOT" 1
assert_ok "Partial trusted dir cleaned up after directory-symlink failure" test ! -e "${TR_ROOT}/${DIRSYM_REL}"

# Test non-root trusted_root refusal when running as root
UNTRUSTED_TR="${WORK}/untrusted_tr"
mkdir -p "$UNTRUSTED_TR"
chown "${CI_USER}:${CI_USER}" "$UNTRUSTED_TR"
assert_fail "Production fd_copy_release.py rejects non-root-owned trusted_root when root" \
  timeout 5 python3 "$FD_COPY" "$IN_ROOT" "$VALID_REL" "$UNTRUSTED_TR" 1

# Test hardlink attack refusal using exact production helper
HARD_TEST_REL="20261120-121212121212"
mkdir -p "${IN_ROOT}/${HARD_TEST_REL}"
cp "${IN_ROOT}/${VALID_REL}/backend-${VALID_REL}.tar.gz" "${IN_ROOT}/${HARD_TEST_REL}/backend-${HARD_TEST_REL}.tar.gz"
cp "${IN_ROOT}/${VALID_REL}/frontend-${VALID_REL}.tar.gz" "${IN_ROOT}/${HARD_TEST_REL}/frontend-${HARD_TEST_REL}.tar.gz"
cp "${IN_ROOT}/${VALID_REL}/release-${VALID_REL}.json" "${IN_ROOT}/${HARD_TEST_REL}/release-${HARD_TEST_REL}.json"
touch "${WORK}/extra_target"
ln -f "${WORK}/extra_target" "${IN_ROOT}/${HARD_TEST_REL}/SHA256SUMS"
chown -R "${CI_USER}:${CI_USER}" "${IN_ROOT}/${HARD_TEST_REL}"
assert_fail "Production fd_copy_release.py rejects hardlinked incoming file (nlink == 2)" \
  timeout 5 python3 "$FD_COPY" "$IN_ROOT" "$HARD_TEST_REL" "$TR_ROOT" 1
assert_ok "Partial trusted dir cleaned up after hardlink failure" test ! -e "${TR_ROOT}/${HARD_TEST_REL}"

# Test symlink attack refusal via kernel O_NOFOLLOW using exact production helper
SYM_TEST_REL="20261120-343434343434"
mkdir -p "${IN_ROOT}/${SYM_TEST_REL}"
cp "${IN_ROOT}/${VALID_REL}/backend-${VALID_REL}.tar.gz" "${IN_ROOT}/${SYM_TEST_REL}/backend-${SYM_TEST_REL}.tar.gz"
cp "${IN_ROOT}/${VALID_REL}/frontend-${VALID_REL}.tar.gz" "${IN_ROOT}/${SYM_TEST_REL}/frontend-${SYM_TEST_REL}.tar.gz"
cp "${IN_ROOT}/${VALID_REL}/release-${VALID_REL}.json" "${IN_ROOT}/${SYM_TEST_REL}/release-${SYM_TEST_REL}.json"
ln -s /etc/passwd "${IN_ROOT}/${SYM_TEST_REL}/SHA256SUMS"
assert_fail "Production fd_copy_release.py rejects incoming symlink via O_NOFOLLOW" \
  timeout 5 python3 "$FD_COPY" "$IN_ROOT" "$SYM_TEST_REL" "$TR_ROOT" 1
assert_ok "Partial trusted dir cleaned up after symlink failure" test ! -e "${TR_ROOT}/${SYM_TEST_REL}"

# Test FIFO special file non-blocking instant refusal (proves zero O_RDONLY deadlock)
FIFO_TEST_REL="20261120-565656565656"
mkdir -p "${IN_ROOT}/${FIFO_TEST_REL}"
cp "${IN_ROOT}/${VALID_REL}/backend-${VALID_REL}.tar.gz" "${IN_ROOT}/${FIFO_TEST_REL}/backend-${FIFO_TEST_REL}.tar.gz"
cp "${IN_ROOT}/${VALID_REL}/frontend-${VALID_REL}.tar.gz" "${IN_ROOT}/${FIFO_TEST_REL}/frontend-${FIFO_TEST_REL}.tar.gz"
cp "${IN_ROOT}/${VALID_REL}/release-${VALID_REL}.json" "${IN_ROOT}/${FIFO_TEST_REL}/release-${FIFO_TEST_REL}.json"
mkfifo "${IN_ROOT}/${FIFO_TEST_REL}/SHA256SUMS"
assert_fail "Production fd_copy_release.py rejects FIFO immediately without blocking (O_NONBLOCK)" \
  timeout 5 python3 "$FD_COPY" "$IN_ROOT" "$FIFO_TEST_REL" "$TR_ROOT" 1
assert_ok "Partial trusted dir cleaned up after FIFO failure" test ! -e "${TR_ROOT}/${FIFO_TEST_REL}"

# Test file-size limit (> 1 MiB SHA256SUMS) & cleanup on failure
BIG_TEST_REL="20261120-676767676767"
mkdir -p "${IN_ROOT}/${BIG_TEST_REL}"
cp "${IN_ROOT}/${VALID_REL}/backend-${VALID_REL}.tar.gz" "${IN_ROOT}/${BIG_TEST_REL}/backend-${BIG_TEST_REL}.tar.gz"
cp "${IN_ROOT}/${VALID_REL}/frontend-${VALID_REL}.tar.gz" "${IN_ROOT}/${BIG_TEST_REL}/frontend-${BIG_TEST_REL}.tar.gz"
cp "${IN_ROOT}/${VALID_REL}/release-${VALID_REL}.json" "${IN_ROOT}/${BIG_TEST_REL}/release-${BIG_TEST_REL}.json"
dd if=/dev/zero of="${IN_ROOT}/${BIG_TEST_REL}/SHA256SUMS" bs=1024 count=1200 status=none
assert_fail "Production fd_copy_release.py rejects oversized SHA256SUMS (> 1 MiB)" \
  timeout 5 python3 "$FD_COPY" "$IN_ROOT" "$BIG_TEST_REL" "$TR_ROOT" 1
assert_ok "Partial trusted dir cleaned up after oversized artifact failure" test ! -e "${TR_ROOT}/${BIG_TEST_REL}"

# Test directory planted as artifact file refusal
SUBDIR_TEST_REL="20261120-686868686868"
mkdir -p "${IN_ROOT}/${SUBDIR_TEST_REL}/SHA256SUMS"
cp "${IN_ROOT}/${VALID_REL}/backend-${VALID_REL}.tar.gz" "${IN_ROOT}/${SUBDIR_TEST_REL}/backend-${SUBDIR_TEST_REL}.tar.gz"
cp "${IN_ROOT}/${VALID_REL}/frontend-${VALID_REL}.tar.gz" "${IN_ROOT}/${SUBDIR_TEST_REL}/frontend-${SUBDIR_TEST_REL}.tar.gz"
cp "${IN_ROOT}/${VALID_REL}/release-${VALID_REL}.json" "${IN_ROOT}/${SUBDIR_TEST_REL}/release-${SUBDIR_TEST_REL}.json"
assert_fail "Production fd_copy_release.py rejects non-regular directory planted as SHA256SUMS" \
  timeout 5 python3 "$FD_COPY" "$IN_ROOT" "$SUBDIR_TEST_REL" "$TR_ROOT" 1
assert_ok "Partial trusted dir cleaned up after non-regular directory failure" test ! -e "${TR_ROOT}/${SUBDIR_TEST_REL}"

# Real concurrent multi-process TOCTOU race stress test against fd_copy_release.py
RACE_REL="20261120-787878787878"
mkdir -p "${IN_ROOT}/${RACE_REL}"
cp "${IN_ROOT}/${VALID_REL}/backend-${VALID_REL}.tar.gz" "${IN_ROOT}/${RACE_REL}/backend-${RACE_REL}.tar.gz"
cp "${IN_ROOT}/${VALID_REL}/frontend-${VALID_REL}.tar.gz" "${IN_ROOT}/${RACE_REL}/frontend-${RACE_REL}.tar.gz"
cat > "${IN_ROOT}/${RACE_REL}/release-${RACE_REL}.json" <<EOF
{"release_id":"${RACE_REL}","commit_sha":"${VALID_SHA}","branch":"main"}
EOF
(cd "${IN_ROOT}/${RACE_REL}" && sha256sum "backend-${RACE_REL}.tar.gz" "frontend-${RACE_REL}.tar.gz" "release-${RACE_REL}.json" > SHA256SUMS.good)
cp "${IN_ROOT}/${RACE_REL}/SHA256SUMS.good" "${IN_ROOT}/${RACE_REL}/SHA256SUMS"
chown -R "${CI_USER}:${CI_USER}" "${IN_ROOT}/${RACE_REL}"
EXPECTED_SUM="$(cat "${IN_ROOT}/${RACE_REL}/SHA256SUMS.good")"

su -s /bin/bash "$CI_USER" -c "
  for i in \$(seq 1 400); do
    ln -sfn /etc/passwd '${IN_ROOT}/${RACE_REL}/SHA256SUMS' 2>/dev/null || true
    cp -f '${IN_ROOT}/${RACE_REL}/SHA256SUMS.good' '${IN_ROOT}/${RACE_REL}/SHA256SUMS.tmp' 2>/dev/null || true
    mv -f '${IN_ROOT}/${RACE_REL}/SHA256SUMS.tmp' '${IN_ROOT}/${RACE_REL}/SHA256SUMS' 2>/dev/null || true
  done
" &
RACE_PID=$!
RACE_OK=1
for iter in $(seq 1 20); do
  if timeout 5 python3 "$FD_COPY" "$IN_ROOT" "$RACE_REL" "$TR_ROOT" 1 >/dev/null 2>&1; then
    copied_file="${TR_ROOT}/${RACE_REL}/SHA256SUMS"
    if [[ -L "$copied_file" ]] || [[ "$(stat -c '%u:%a' "$copied_file")" != "0:400" ]] || [[ "$(cat "$copied_file")" != "$EXPECTED_SUM" ]]; then
      RACE_OK=0
      break
    fi
  fi
done
wait "$RACE_PID" || true
assert_ok "Concurrent TOCTOU symlink-swap race never leaks /etc/passwd or non-0400/symlink into trusted snapshot" test "$RACE_OK" -eq 1

# Execute exact production helper on valid unprivileged release, assert root:root 0400/0700 & GNU tar extract
assert_ok "Production fd_copy_release.py copies unprivileged stage to root-owned 0700/0400 snapshot" \
  timeout 5 python3 "$FD_COPY" "$IN_ROOT" "$VALID_REL" "$TR_ROOT" 1

assert_ok "Copied trusted stage directory is root-owned (uid=0, mode=0700)" \
  bash -c '[[ "$(stat -c "%u:%a" "$1")" == "0:700" ]]' _ "${TR_ROOT}/${VALID_REL}"
assert_ok "Copied trusted files are root-owned read-only (uid=0, mode=0400)" \
  bash -c 'for f in "$1"/*; do [[ "$(stat -c "%u:%a" "$f")" == "0:400" ]] || exit 1; done' _ "${TR_ROOT}/${VALID_REL}"
assert_ok "Copied trusted snapshot preserves exact SHA-256 integrity" \
  bash -c 'cd "$1" && sha256sum -c SHA256SUMS >/dev/null' _ "${TR_ROOT}/${VALID_REL}"

mkdir -p "${WORK}/ext_be"
assert_ok "Real GNU tar extracts verified trusted snapshot cleanly" \
  tar --no-same-owner --no-same-permissions --no-overwrite-dir -xzf "${TR_ROOT}/${VALID_REL}/backend-${VALID_REL}.tar.gz" -C "${WORK}/ext_be"
assert_ok "Extracted backend manage.py present after GNU tar" test -f "${WORK}/ext_be/manage.py"

echo "=== 4. Native Ubuntu 22.04 systemd-analyze verify verification ==="
UNIT_DIR="${WORK}/systemd_check"
mkdir -p "${UNIT_DIR}/kdr-backend.service.d" "${WORK}/mock_rel"
printf '#!/bin/sh\nexit 0\n' > "${WORK}/mock_gunicorn"
chmod 0755 "${WORK}/mock_gunicorn"

cat > "${UNIT_DIR}/kdr-backend.service" <<EOF
[Unit]
Description=KDR Backend Verification Unit

[Service]
Type=simple
WorkingDirectory=${WORK}/mock_rel
ExecStart=${WORK}/mock_gunicorn --workers 4 --bind 127.0.0.1:8015 kdr_backend.wsgi:application
EOF

cat > "${UNIT_DIR}/kdr-backend.service.d/release.conf" <<EOF
[Service]
WorkingDirectory=${WORK}/mock_rel
ExecStart=
ExecStart=${WORK}/mock_gunicorn --workers 4 --bind 127.0.0.1:8015 kdr_backend.wsgi:application
EOF

assert_ok "Native systemd-analyze verify passes on valid generated service + drop-in without unit diagnostics" \
  bash -c 'out="$(systemd-analyze verify --man=no "$1" 2>&1)" && ! printf "%s\n" "$out" | grep -qE "($2|$1|release\.conf)"' _ "${UNIT_DIR}/kdr-backend.service" "$UNIT_DIR"

cat > "${UNIT_DIR}/kdr-backend.service.d/release.conf" <<'EOF'
[Service]
WorkingDirectory=relative/invalid/path
ExecStart=
ExecStart=not-absolute
EOF
assert_ok "Native systemd-analyze verify detects malformed drop-in before activation" \
  bash -c 'out="$(systemd-analyze verify --man=no "$1" 2>&1 || true)"; printf "%s\n" "$out" | grep -qE "($2|$1|release\.conf)"' _ "${UNIT_DIR}/kdr-backend.service" "$UNIT_DIR"

echo "============================================================"
echo "[SUMMARY] All ${PASS_COUNT} native Ubuntu 22.04 root verification checks PASSED."
echo "============================================================"
