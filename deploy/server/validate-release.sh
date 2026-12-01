#!/usr/bin/env bash
# Validate incoming KDR Softwares release artifacts cleanly.
# Usage: kdr-validate-release <RELEASE_ID> [EXPECTED_COMMIT_SHA]
#
# Enforces:
# 1. Strict argument count and format checks (no unknown flags or injection tokens)
# 2. Hardcoded trusted staging root when invoked as root (overrides permitted ONLY in non-root KDR_TEST_MODE=1)
# 3. Race-resistant O_NOFOLLOW + fstat() regular-file & single-hardlink verification on open descriptors
# 4. Strict SHA256SUMS 3-file coverage computed directly from verified file descriptors
# 5. Release manifest JSON validation (release_id, commit_sha, branch == 'main')
# 6. Python tarfile inspection from open verified FDs blocking traversal, absolute paths, symlinks,
#    hardlinks, special files, duplicate paths, suid/sgid bits, forbidden secrets/sqlite/caches/.git
# 7. Mandatory backend Django entrypoints & frontend prerendered SEO/asset entrypoints

set -euo pipefail
umask 027

fail() {
  echo "[VALIDATE ERROR] $*" >&2
  exit 1
}

if [[ $# -lt 1 || $# -gt 2 ]]; then
  fail "Usage: kdr-validate-release <RELEASE_ID> [EXPECTED_SHA]"
fi

RELEASE_ID="$1"
EXPECTED_SHA="${2:-}"

if [[ ! "$RELEASE_ID" =~ ^20[0-9]{6}-[0-9a-f]{7,40}$ ]]; then
  fail "Invalid release identifier: '$RELEASE_ID'. Expected YYYYMMDD-<hexsha>."
fi
if [[ -n "$EXPECTED_SHA" && ! "$EXPECTED_SHA" =~ ^[0-9a-f]{7,40}$ ]]; then
  fail "Invalid expected commit SHA: '$EXPECTED_SHA'."
fi

if [[ "${KDR_TEST_MODE:-0}" == "1" && "${EUID:-$(id -u)}" -ne 0 ]]; then
  STAGING_ROOT="${KDR_STAGING_ROOT:-/tmp/kdr-test-trusted}"
  REQUIRE_ROOT_OWNERSHIP=0
else
  # Hardcoded root staging paths when invoked as root (never accept external path env overrides)
  if [[ -d "/var/lib/kdr-deploy/trusted/${RELEASE_ID}" ]]; then
    STAGING_ROOT="/var/lib/kdr-deploy/trusted"
    REQUIRE_ROOT_OWNERSHIP=1
  else
    STAGING_ROOT="/var/lib/kdr-deploy/incoming"
    REQUIRE_ROOT_OWNERSHIP=0
  fi
fi

echo "[validate] Opening release artifacts with O_NOFOLLOW + fstat verification & inspecting archives..."
python3 - "$STAGING_ROOT" "$RELEASE_ID" "$EXPECTED_SHA" "$REQUIRE_ROOT_OWNERSHIP" <<'PYEOF'
import hashlib
import json
import os
import posixpath
import re
import stat
import sys
import tarfile

staging_root, release_id, expected_sha, req_root_raw = sys.argv[1:5]
require_root = req_root_raw == "1" and (getattr(os, "geteuid", lambda: 1)() == 0)
is_posix = os.name == "posix"

FORBIDDEN_PARTS = {"__pycache__", ".git", ".ssh"}
FORBIDDEN_SUFFIXES = (".pyc", ".pyo", ".sqlite3", ".sqlite", ".db", ".pem", ".key")
FORBIDDEN_NAMES = {".env", "id_rsa", "id_ed25519"}


def open_nofollow_dir(parent_fd, name_or_path: str) -> int:
    if is_posix and hasattr(os, "O_NOFOLLOW") and hasattr(os, "O_DIRECTORY"):
        flags = os.O_RDONLY | os.O_NOFOLLOW | os.O_DIRECTORY
        fd = os.open(name_or_path, flags, dir_fd=parent_fd)
    else:
        target = os.path.join(staging_root, name_or_path) if parent_fd is not None else name_or_path
        if os.path.islink(target) or not os.path.isdir(target):
            raise SystemExit(f"[VALIDATE ERROR] Staging directory missing or is a symlink: {target}")
        fd = -1
    if fd >= 0:
        st = os.fstat(fd)
        if not stat.S_ISDIR(st.st_mode):
            os.close(fd)
            raise SystemExit(f"[VALIDATE ERROR] Staging path is not a directory: {name_or_path}")
        if require_root and st.st_uid != 0:
            os.close(fd)
            raise SystemExit(f"[VALIDATE ERROR] Trusted snapshot dir not owned by root: uid={st.st_uid}")
    return fd


def open_verified_file(stage_fd: int, stage_dir_path: str, fname: str, max_bytes: int):
    nonblock_flag = getattr(os, "O_NONBLOCK", 0)
    if is_posix and hasattr(os, "O_NOFOLLOW") and stage_fd >= 0:
        # O_NONBLOCK prevents FIFO/device open() from blocking before fstat() checks S_ISREG
        fd = os.open(fname, os.O_RDONLY | os.O_NOFOLLOW | nonblock_flag, dir_fd=stage_fd)
    else:
        fpath = os.path.join(stage_dir_path, fname)
        if os.path.islink(fpath) or not os.path.isfile(fpath):
            raise SystemExit(f"[VALIDATE ERROR] Missing or symlinked release file: {fpath}")
        fd = os.open(fpath, os.O_RDONLY | getattr(os, "O_BINARY", 0))
    try:
        st = os.fstat(fd)
        if not stat.S_ISREG(st.st_mode):
            raise SystemExit(f"[VALIDATE ERROR] Release artifact is not a regular file: {fname}")
        if is_posix and st.st_nlink != 1:
            raise SystemExit(f"[VALIDATE ERROR] Refusing hardlinked release artifact ({st.st_nlink} links): {fname}")
        if st.st_size > max_bytes:
            raise SystemExit(f"[VALIDATE ERROR] Release artifact exceeds maximum allowed size: {fname} ({st.st_size} bytes)")
        if require_root and st.st_uid != 0:
            raise SystemExit(f"[VALIDATE ERROR] Trusted snapshot file not owned by root: {fname} (uid={st.st_uid})")
        return os.fdopen(fd, "rb")
    except BaseException:
        os.close(fd)
        raise


def sha256_fileobj(fobj) -> str:
    h = hashlib.sha256()
    fobj.seek(0)
    while True:
        chunk = fobj.read(65536)
        if not chunk:
            break
        h.update(chunk)
    fobj.seek(0)
    return h.hexdigest()


def validate_archive(fobj, kind: str) -> None:
    seen_files = set()
    all_files = set()
    fobj.seek(0)
    try:
        tf = tarfile.open(fileobj=fobj, mode="r:gz")
    except Exception as exc:
        raise SystemExit(f"[{kind}] Failed to open tar.gz archive: {exc}")

    with tf:
        for member in tf.getmembers():
            raw = member.name
            if "\\" in raw or raw.startswith("/") or "\x00" in raw:
                raise SystemExit(f"[{kind}] Unsafe path syntax in archive: {raw!r}")

            parts = [p for p in raw.split("/") if p]
            if any(p == ".." for p in parts) or (parts and ":" in parts[0]):
                raise SystemExit(f"[{kind}] Path traversal or drive prefix detected: {raw!r}")

            if member.issym() or member.islnk():
                raise SystemExit(f"[{kind}] Disallowed symlink/hardlink entry: {raw!r}")
            if member.isdev() or member.ischr() or member.isblk() or member.isfifo():
                raise SystemExit(f"[{kind}] Disallowed special device/FIFO entry: {raw!r}")
            if not (member.isfile() or member.isdir()):
                raise SystemExit(f"[{kind}] Disallowed non-regular archive entry type={member.type!r}: {raw!r}")

            if member.mode & 0o6000:
                raise SystemExit(f"[{kind}] Disallowed setuid/setgid mode bits on {raw!r}")

            trimmed = raw
            while trimmed.startswith("./"):
                trimmed = trimmed[2:]
            norm = posixpath.normpath(trimmed or ".")
            if norm in (".", ""):
                continue
            if norm == ".." or norm.startswith("../"):
                raise SystemExit(f"[{kind}] Normalized path escapes root: {raw!r}")

            if member.isfile():
                if norm in seen_files:
                    raise SystemExit(f"[{kind}] Duplicate archive file entry detected: {norm!r}")
                seen_files.add(norm)
                all_files.add(norm)

            norm_parts = norm.split("/")
            base = norm_parts[-1].lower()
            if any(part.lower() in FORBIDDEN_PARTS for part in norm_parts):
                raise SystemExit(f"[{kind}] Forbidden directory in archive: {norm!r}")
            if base in FORBIDDEN_NAMES or base.startswith(".env."):
                raise SystemExit(f"[{kind}] Forbidden secret/env file in archive: {norm!r}")
            if base.endswith(FORBIDDEN_SUFFIXES):
                raise SystemExit(f"[{kind}] Forbidden file extension in archive: {norm!r}")

            if kind == "backend" and "node_modules" in norm_parts:
                raise SystemExit(f"[backend] Unexpected node_modules entry in backend archive: {norm!r}")
            if kind == "frontend" and base.endswith(".py"):
                raise SystemExit(f"[frontend] Unexpected Python file in frontend archive: {norm!r}")

    if kind == "backend":
        required = {"manage.py", "kdr_backend/settings.py", "kdr_backend/wsgi.py", "kdr_backend/urls.py", "requirements.txt"}
    else:
        required = {"index.html", "robots.txt", "sitemap.xml", "llms.txt", "llms-full.txt", "products/cardflow/index.html"}
        if not any(f.startswith("assets/") for f in all_files):
            raise SystemExit("[frontend] Missing assets/ files in frontend archive")

    missing = sorted(required - all_files)
    if missing:
        raise SystemExit(f"[{kind}] Archive missing mandatory production files: {missing}")


stage_dir_path = os.path.join(staging_root, release_id)
root_fd = open_nofollow_dir(None, staging_root)
try:
    stage_fd = open_nofollow_dir(root_fd if root_fd >= 0 else None, release_id if root_fd >= 0 else stage_dir_path)
except FileNotFoundError:
    raise SystemExit(f"[VALIDATE ERROR] Staging directory missing: {stage_dir_path}")
except OSError as exc:
    raise SystemExit(f"[VALIDATE ERROR] Cannot safely open staging directory {stage_dir_path}: {exc}")
finally:
    if root_fd >= 0:
        os.close(root_fd)

backend_name = f"backend-{release_id}.tar.gz"
frontend_name = f"frontend-{release_id}.tar.gz"
manifest_name = f"release-{release_id}.json"
expected_names = {backend_name, frontend_name, manifest_name}

try:
    with (
        open_verified_file(stage_fd, stage_dir_path, "SHA256SUMS", 1024 * 1024) as f_sum,
        open_verified_file(stage_fd, stage_dir_path, manifest_name, 2 * 1024 * 1024) as f_man,
        open_verified_file(stage_fd, stage_dir_path, backend_name, 1024 * 1024 * 1024) as f_be,
        open_verified_file(stage_fd, stage_dir_path, frontend_name, 512 * 1024 * 1024) as f_fe,
    ):
        checksum_text = f_sum.read().decode("utf-8")
        recorded = {}
        for raw_line in checksum_text.splitlines():
            line = raw_line.strip()
            if not line:
                continue
            parts = line.split()
            if len(parts) != 2 or not re.fullmatch(r"[0-9a-fA-F]{64}", parts[0]):
                raise SystemExit(f"Malformed SHA256SUMS line: {line!r}")
            fname = parts[1].lstrip("*")
            if fname in recorded:
                raise SystemExit(f"Duplicate SHA256SUMS entry: {fname}")
            recorded[fname] = parts[0].lower()

        if set(recorded.keys()) != expected_names:
            raise SystemExit(f"SHA256SUMS file list mismatch: got {sorted(recorded)}, expected {sorted(expected_names)}")

        actual = {
            backend_name: sha256_fileobj(f_be),
            frontend_name: sha256_fileobj(f_fe),
            manifest_name: sha256_fileobj(f_man),
        }
        for name, expected_hex in recorded.items():
            if actual[name] != expected_hex:
                raise SystemExit(f"[VALIDATE ERROR] SHA-256 mismatch for {name}: {actual[name]} != {expected_hex}")
        print("[validate] Strict SHA256SUMS & descriptor integrity verified.")

        f_man.seek(0)
        data = json.load(f_man)
        if not isinstance(data, dict):
            raise SystemExit("Manifest must be a JSON object")
        if data.get("release_id") != release_id:
            raise SystemExit(f"Manifest release_id mismatch: {data.get('release_id')} != {release_id}")
        commit_sha = str(data.get("commit_sha", ""))
        if not re.fullmatch(r"[0-9a-f]{7,40}", commit_sha):
            raise SystemExit(f"Invalid manifest commit_sha: {commit_sha!r}")
        short_part = release_id.split("-", 1)[1]
        if not (commit_sha.startswith(short_part) or release_id.endswith(commit_sha)):
            raise SystemExit(f"Manifest commit_sha mismatch: {commit_sha} vs {release_id}")
        if expected_sha:
            if len(expected_sha) >= len(commit_sha):
                if not (commit_sha == expected_sha or (len(commit_sha) >= 12 and expected_sha.startswith(commit_sha) and len(expected_sha) == 12)):
                    raise SystemExit(f"Manifest commit_sha ({commit_sha}) != expected ({expected_sha})")
            elif not commit_sha.startswith(expected_sha):
                raise SystemExit(f"Manifest commit_sha ({commit_sha}) != expected ({expected_sha})")
        if data.get("branch") != "main":
            raise SystemExit(f"Manifest branch must be 'main', got {data.get('branch')!r}")
        print(f"[validate] Manifest OK: release={release_id} sha={commit_sha[:12]}")

        validate_archive(f_be, "backend")
        validate_archive(f_fe, "frontend")
        print("[validate] tarfile safety, duplicate-path, and mandatory file checks passed.")
except (FileNotFoundError, OSError) as exc:
    raise SystemExit(f"[VALIDATE ERROR] Unsafe or missing release file in {stage_dir_path}: {exc}")
finally:
    if stage_fd >= 0:
        os.close(stage_fd)
PYEOF

echo "[validate] All archive integrity, safety, and content checks passed for ${RELEASE_ID}."
