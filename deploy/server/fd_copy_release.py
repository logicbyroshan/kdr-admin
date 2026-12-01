#!/usr/bin/env python3
"""Race-resistant file-descriptor copy helper for KDR release staging.

Copies incoming release artifacts into a root-owned 0700/0400 trusted snapshot
using O_NOFOLLOW, O_DIRECTORY, O_NONBLOCK (preventing FIFO blocking DoS),
fstat() regular-file & single-hardlink checks, and fchown/fchmod directly on
open file descriptors so symlinks cannot be raced.

Guarantees automatic cleanup of partial destination directories on any failure.
"""

from __future__ import annotations

import os
import re
import shutil
import stat
import sys


RELEASE_ID_RE = re.compile(r"^20[0-9]{6}-[0-9a-f]{7,40}$")


def safe_rmtree(path: str) -> None:
    if os.path.islink(path) or not os.path.exists(path):
        return
    for root_dir, dirs, files in os.walk(path, topdown=False, followlinks=False):
        for fn in files:
            p = os.path.join(root_dir, fn)
            if not os.path.islink(p):
                try:
                    os.chmod(p, 0o600)
                except OSError:
                    pass
        for dn in dirs:
            p = os.path.join(root_dir, dn)
            if not os.path.islink(p):
                try:
                    os.chmod(p, 0o700)
                except OSError:
                    pass
    try:
        os.chmod(path, 0o700)
    except OSError:
        pass
    shutil.rmtree(path, ignore_errors=True)


def ensure_root_dir(parent_fd: int | None, name_or_path: str, full_path: str, mode: int, running_as_root: bool) -> int:
    is_posix = os.name == "posix"
    if os.path.islink(full_path):
        raise SystemExit(f"[DEPLOY ERROR] Refusing symlinked trusted directory: {full_path}")
    if is_posix and hasattr(os, "O_NOFOLLOW") and hasattr(os, "O_DIRECTORY"):
        try:
            fd = os.open(name_or_path, os.O_RDONLY | os.O_NOFOLLOW | os.O_DIRECTORY, dir_fd=parent_fd)
        except FileNotFoundError:
            os.mkdir(name_or_path, mode, dir_fd=parent_fd)
            fd = os.open(name_or_path, os.O_RDONLY | os.O_NOFOLLOW | os.O_DIRECTORY, dir_fd=parent_fd)
        st = os.fstat(fd)
        if not stat.S_ISDIR(st.st_mode):
            os.close(fd)
            raise SystemExit(f"[DEPLOY ERROR] Trusted path is not a directory: {full_path}")
        if running_as_root:
            if st.st_uid != 0:
                os.close(fd)
                raise SystemExit(f"[DEPLOY ERROR] Trusted path not owned by root: {full_path} (uid={st.st_uid})")
            if hasattr(os, "fchown"):
                os.fchown(fd, 0, 0)
        if hasattr(os, "fchmod"):
            os.fchmod(fd, mode)
        return fd
    os.makedirs(full_path, exist_ok=True)
    return -1


def copy_release_to_trusted(incoming_root: str, release_id: str, trusted_root: str, running_as_root: bool) -> None:
    if not RELEASE_ID_RE.fullmatch(release_id):
        raise SystemExit(f"[DEPLOY ERROR] Invalid release ID for FD copy: {release_id!r}")

    is_posix = os.name == "posix"
    trusted_stage = os.path.join(trusted_root, release_id)

    if is_posix and (not hasattr(os, "O_NOFOLLOW") or not hasattr(os, "O_DIRECTORY")):
        raise SystemExit("[DEPLOY ERROR] OS missing O_NOFOLLOW / O_DIRECTORY required for race-resistant copy.")

    if os.path.islink(trusted_root):
        raise SystemExit(f"[DEPLOY ERROR] Trusted root cannot be a symlink: {trusted_root}")
    if os.path.islink(trusted_stage):
        raise SystemExit(f"[DEPLOY ERROR] Trusted stage cannot be a symlink: {trusted_stage}")

    trusted_root_fd = ensure_root_dir(None, trusted_root, trusted_root, 0o700, running_as_root)
    dst_dir_fd = -1
    created_stage = False
    try:
        if os.path.exists(trusted_stage):
            safe_rmtree(trusted_stage)

        dst_dir_fd = ensure_root_dir(
            trusted_root_fd if trusted_root_fd >= 0 else None,
            release_id if trusted_root_fd >= 0 else trusted_stage,
            trusted_stage,
            0o700,
            running_as_root,
        )
        created_stage = True
    finally:
        if trusted_root_fd >= 0:
            os.close(trusted_root_fd)

    in_stage_fd = -1
    succeeded = False
    try:
        try:
            if is_posix:
                in_root_fd = os.open(incoming_root, os.O_RDONLY | os.O_NOFOLLOW | os.O_DIRECTORY)
                try:
                    in_stage_fd = os.open(release_id, os.O_RDONLY | os.O_NOFOLLOW | os.O_DIRECTORY, dir_fd=in_root_fd)
                finally:
                    os.close(in_root_fd)
            else:
                in_stage_path = os.path.join(incoming_root, release_id)
                if os.path.islink(in_stage_path) or not os.path.isdir(in_stage_path):
                    raise SystemExit(f"[DEPLOY ERROR] Incoming directory missing or symlink: {in_stage_path}")
        except (FileNotFoundError, NotADirectoryError, OSError) as exc:
            raise SystemExit(f"[DEPLOY ERROR] Unsafe or missing incoming directory {incoming_root}/{release_id}: {exc}")

        required_files = [
            (f"backend-{release_id}.tar.gz", 1024 * 1024 * 1024),
            (f"frontend-{release_id}.tar.gz", 512 * 1024 * 1024),
            (f"release-{release_id}.json", 2 * 1024 * 1024),
            ("SHA256SUMS", 1024 * 1024),
        ]
        nonblock_flag = getattr(os, "O_NONBLOCK", 0)

        for fname, max_bytes in required_files:
            if is_posix:
                # O_NONBLOCK prevents FIFO/device open() from blocking root before fstat() checks S_ISREG
                src_fd = os.open(fname, os.O_RDONLY | os.O_NOFOLLOW | nonblock_flag, dir_fd=in_stage_fd)
            else:
                src_path = os.path.join(incoming_root, release_id, fname)
                if os.path.islink(src_path) or not os.path.isfile(src_path):
                    raise SystemExit(f"[DEPLOY ERROR] Missing or symlinked incoming artifact: {src_path}")
                src_fd = os.open(src_path, os.O_RDONLY | getattr(os, "O_BINARY", 0))

            try:
                st = os.fstat(src_fd)
                if not stat.S_ISREG(st.st_mode):
                    raise SystemExit(f"[DEPLOY ERROR] Incoming artifact is not a regular file: {fname}")
                if is_posix and st.st_nlink != 1:
                    raise SystemExit(f"[DEPLOY ERROR] Refusing hardlinked incoming artifact ({st.st_nlink} links): {fname}")
                if st.st_size > max_bytes:
                    raise SystemExit(f"[DEPLOY ERROR] Incoming artifact too large: {fname} ({st.st_size} bytes)")

                if is_posix:
                    dst_fd = os.open(
                        fname,
                        os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW,
                        0o400,
                        dir_fd=dst_dir_fd,
                    )
                else:
                    dst_fd = os.open(
                        os.path.join(trusted_stage, fname),
                        os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0),
                        0o600,
                    )

                try:
                    copied = 0
                    while True:
                        chunk = os.read(src_fd, 65536)
                        if not chunk:
                            break
                        copied += len(chunk)
                        if copied > max_bytes:
                            raise SystemExit(f"[DEPLOY ERROR] Streamed size exceeded max limit while copying {fname}")
                        view = memoryview(chunk)
                        written = 0
                        while written < len(chunk):
                            written += os.write(dst_fd, view[written:])

                    dst_st = os.fstat(dst_fd)
                    if not stat.S_ISREG(dst_st.st_mode):
                        raise SystemExit(f"[DEPLOY ERROR] Destination descriptor is not regular file: {fname}")
                    if is_posix:
                        if running_as_root and hasattr(os, "fchown"):
                            os.fchown(dst_fd, 0, 0)
                        if hasattr(os, "fchmod"):
                            os.fchmod(dst_fd, 0o400)
                    os.fsync(dst_fd)
                finally:
                    os.close(dst_fd)
            finally:
                os.close(src_fd)

        succeeded = True
    except (FileNotFoundError, FileExistsError, OSError) as exc:
        raise SystemExit(f"[DEPLOY ERROR] Race-resistant FD copy failed: {exc}")
    finally:
        if in_stage_fd >= 0:
            os.close(in_stage_fd)
        if dst_dir_fd >= 0:
            os.close(dst_dir_fd)
        if created_stage and not succeeded:
            safe_rmtree(trusted_stage)


def main(argv: list[str]) -> int:
    if len(argv) != 5:
        raise SystemExit("Usage: fd_copy_release.py <incoming_root> <release_id> <trusted_root> <running_as_root:0|1>")
    incoming_root, release_id, trusted_root, running_root_raw = argv[1:5]
    running_as_root = running_root_raw == "1" and (getattr(os, "geteuid", lambda: 1)() == 0)
    copy_release_to_trusted(incoming_root, release_id, trusted_root, running_as_root)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
