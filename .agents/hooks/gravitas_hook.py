#!/usr/bin/env python3
"""Windows- & Antigravity-2.0-compatible GRAVITAS mechanical enforcement hook.

Implements the official Antigravity hooks.json JSON stdin/stdout contract
(`SessionStart`, `PreToolUse`, `PostToolUse`, `Stop`) using `python` on
Windows/POSIX and supporting both Antigravity 2.0 (`read_file`/`write_file`/
`edit_file` with `Path`) and legacy Antigravity tool schemas (`view_file`/
`write_to_file`/`replace_file_content` with `AbsolutePath`/`TargetFile`).

Enforces mechanically:
1. Secret & restricted path protection (`.env`, keys, `.sqlite3`, `.git/` config).
2. Read-before-write on existing workspace files (GRAVITAS Invariant 1).
3. Contract mode action lock & declared `allowed_write_scope` boundaries (Invariant 2).
4. Interactive confirmation (`force_ask`) on destructive or production/deploy actions.
5. Exact-retry failure prevention (Invariant 4).
6. Stop-time verification gate requiring fresh PASS evidence after code writes (Invariants 3 & 5).
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

READ_ONLY_MODES = frozenset({
    "answer", "research", "plan", "review", "security-review",
    "plan-only", "review-only",
})

READ_TOOLS = frozenset({
    "read_file", "view_file", "grep_search", "find_by_name", "list_dir",
})

WRITE_TOOLS = frozenset({
    "write_file", "edit_file", "create_file",
    "write_to_file", "replace_file_content", "multi_replace_file_content",
})

SAFE_ENV_EXAMPLES = frozenset({".env.example", ".env.production.example"})

SENSITIVE_EXTENSIONS = (".pem", ".key", ".p12", ".pfx", ".sqlite3", ".sqlite")
SENSITIVE_FILENAMES = frozenset({".env", "id_rsa", "id_ed25519", "credentials.json"})

HIGH_STAKES_SHELL_PATTERNS = (
    re.compile(r"\brm\s+-[a-z]*[rf]", re.I),
    re.compile(r"\bRemove-Item\b.*-Recurse", re.I),
    re.compile(r"\bgit\s+(reset\s+--hard|clean\s+-[a-z]*[fd]|push\s+(--force|-f)\b)", re.I),
    re.compile(r"\b(DROP\s+(TABLE|DATABASE)|TRUNCATE\s+TABLE)\b", re.I),
    re.compile(r"\bmanage\.py\s+(flush|migrate)\b", re.I),
    re.compile(r"\b(curl|wget)\b[^|]*\|\s*(ba)?sh\b", re.I),
    re.compile(r"\b(ssh|scp|rsync)\b", re.I),
)

VALIDATOR_PATTERNS = (
    re.compile(r"\bmanage\.py\s+(test|check|makemigrations\s+--check)\b", re.I),
    re.compile(r"\bcompileall\b", re.I),
    re.compile(r"\bnpm\s+run\s+(lint|build|test)\b", re.I),
    re.compile(r"\b(pytest|vitest|jest|oxlint|tsc|mypy|ruff|eslint)\b", re.I),
    re.compile(r"\bunittest\s+discover\b", re.I),
    re.compile(r"\btest_receiver_(security|ubuntu_root)\.sh\b", re.I),
    re.compile(r"\bgravitas_cli\s+(validator|verify|doctor)\b", re.I),
    re.compile(r"\bdoctor\.py\b", re.I),
)

SECRET_REDACTIONS = (
    (re.compile(r"(?i)(authorization\s*[:=]\s*bearer\s+)([^\s,;]+)"), r"\1[REDACTED]"),
    (re.compile(r"\b(?:sk|rk|pk|ghp|gho|github_pat)_[A-Za-z0-9_-]{8,}\b"), "[REDACTED_SECRET]"),
    (re.compile(r"(?i)\b([A-Z][A-Z0-9_]*(?:TOKEN|SECRET|API_KEY|PASSWORD)\s*[:=]\s*)([^\s,;]+)"), r"\1[REDACTED]"),
)

CODE_MUTATION_ROOTS = ("src/", "scripts/", "backend/", "deploy/", "infrastructure/", ".github/", ".agents/hooks/")


def _evidence_file(session_dir: Path) -> Path:
    return session_dir / "project_evidence.jsonl"


def _failures_file(session_dir: Path) -> Path:
    return session_dir / "project_failures.jsonl"


def _stop_log_file(session_dir: Path) -> Path:
    return session_dir / "project_stop_gate.log"


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _resolve_workspace(payload: dict) -> Path:
    roots = payload.get("workspacePaths") or payload.get("workspace_paths") or []
    if isinstance(roots, list) and roots:
        first = Path(str(roots[0]))
        if first.is_dir():
            return first.resolve()
    return Path(__file__).resolve().parents[2]


def _conversation_key(payload: dict) -> str:
    raw = payload.get("conversationId") or payload.get("conversation_id") or ""
    if isinstance(raw, str) and raw.strip():
        digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]
        return f"conversation-{digest}"
    return "legacy-default"


def _session_dir(workspace: Path, payload: dict, *, create: bool = False) -> Path:
    path = workspace / ".gravitas" / "sessions" / _conversation_key(payload)
    if create:
        path.mkdir(parents=True, exist_ok=True)
    return path


def _canonical_path(raw: str, workspace: Path) -> Path:
    text = str(raw).strip()
    if os.name == "nt":
        text = text.replace("\\", "/")
    candidate = Path(text)
    if not candidate.is_absolute():
        candidate = workspace / candidate
    return candidate.resolve(strict=False)


def _path_key(path: Path) -> str:
    return os.path.normcase(str(path.resolve(strict=False)))


def _rel_posix(path: Path, workspace: Path) -> str:
    try:
        return path.resolve(strict=False).relative_to(workspace.resolve(strict=False)).as_posix()
    except ValueError:
        return path.as_posix()


def _file_sha256(path: Path) -> str | None:
    try:
        if not path.is_file():
            return None
        h = hashlib.sha256()
        with path.open("rb") as f:
            while chunk := f.read(65536):
                h.update(chunk)
        return h.hexdigest()
    except OSError:
        return None


def _extract_tool_call(payload: dict) -> tuple[str, dict]:
    call = payload.get("toolCall")
    if isinstance(call, dict):
        name = call.get("name") or ""
        args = call.get("args") or {}
        if isinstance(name, str) and isinstance(args, dict):
            return name, args
    name = payload.get("tool_name") or ""
    args = payload.get("tool_input") or {}
    return (name if isinstance(name, str) else "", args if isinstance(args, dict) else {})


def _extract_target_path(tool: str, args: dict) -> str:
    if tool in ("read_file", "view_file"):
        for key in ("Path", "path", "AbsolutePath", "absolute_path", "TargetFile", "target_file"):
            if isinstance(args.get(key), str) and args[key].strip():
                return args[key].strip()
    elif tool in WRITE_TOOLS:
        for key in ("Path", "path", "TargetFile", "target_file", "AbsolutePath", "absolute_path"):
            if isinstance(args.get(key), str) and args[key].strip():
                return args[key].strip()
    return ""


def _is_sensitive_path(path: Path, workspace: Path) -> str | None:
    rel = _rel_posix(path, workspace).lower()
    name = path.name.lower()
    if name in SAFE_ENV_EXAMPLES:
        return None
    if name in SENSITIVE_FILENAMES or name.startswith(".env."):
        return f"Protected secret/credential path denied: {path.name}"
    if name.endswith(SENSITIVE_EXTENSIONS):
        return f"Protected key/database artifact denied: {path.name}"
    if rel == ".git" or rel.startswith(".git/"):
        return f"Protected Git internal path denied: {rel}"
    return None


def _is_high_stakes_write(path: Path, workspace: Path) -> str | None:
    rel = _rel_posix(path, workspace).lower()
    if rel.startswith("deploy/") or rel.startswith(".github/workflows/"):
        return f"High-stakes deployment/CI file modification requires explicit confirmation: {rel}"
    if "/migrations/" in rel and rel.endswith(".py") and path.exists():
        return f"Modifying an existing migration file requires explicit confirmation: {rel}"
    return None


def _shell_is_read_only(command: str) -> bool:
    cmd = command.strip()
    if not cmd:
        return True
    if any(op in cmd for op in (">", ">>", "<", "|", "$(", "`")):
        return False
    readonly_prefixes = (
        "git status", "git diff", "git log", "git branch", "git show", "git rev-list",
        "ls", "dir", "cat ", "type ", "rg ", "grep ", "find ",
    )
    segments = [seg.strip() for seg in re.split(r"(?:&&|\|\||;|\r|\n)+", cmd) if seg.strip()]
    if not segments:
        return True
    return all(seg.lower() in {"ls", "dir", "pwd", "git status", "git diff", "git log", "git branch"} or seg.lower().startswith(readonly_prefixes) for seg in segments)


def _is_sensitive_shell(command: str) -> str | None:
    if _shell_is_read_only(command):
        return None
    lowered = command.lower()
    if re.search(r"(?:>|>>|\brm\b|\bdel\b|\bmv\b|\bcp\b|\bsed\s+-i\b|\btee\b|\bremove-item\b|\bset-content\b|\bout-file\b|\bcopy-item\b|\bmove-item\b|\bopen\().*(\.env\b|id_rsa|id_ed25519|\.pem\b|\.key\b|\.sqlite3\b)", lowered):
        return "Shell command targets protected secret/key/database files; denied."
    return None


def _is_destructive_shell(command: str) -> str | None:
    for pat in HIGH_STAKES_SHELL_PATTERNS:
        if pat.search(command):
            return f"High-stakes/destructive command requires explicit user confirmation: {pat.pattern}"
    return None


def _is_validator_command(command: str) -> bool:
    return any(pat.search(command) for pat in VALIDATOR_PATTERNS)


def _action_fingerprint(tool: str, args: dict) -> str:
    payload = json.dumps({"tool": tool, "args": args}, sort_keys=True)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:16]


def _redact(value: object) -> str:
    text = str(value)
    for pat, repl in SECRET_REDACTIONS:
        text = pat.sub(repl, text)
    return text[:600]


def _load_jsonl(path: Path) -> list[dict]:
    if not path.is_file():
        return []
    entries = []
    with path.open("r", encoding="utf-8", errors="replace") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                obj = json.loads(line)
                if isinstance(obj, dict):
                    entries.append(obj)
            except json.JSONDecodeError:
                pass
    return entries


def _append_jsonl(path: Path, entry: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a", encoding="utf-8") as f:
        f.write(json.dumps(entry) + "\n")


def _load_contract(session_dir: Path) -> dict:
    contract_path = session_dir / "contract.json"
    if not contract_path.is_file():
        return {}
    try:
        data = json.loads(contract_path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, json.JSONDecodeError):
        return {}


def _ensure_baseline_session(workspace: Path, payload: dict) -> Path:
    sdir = _session_dir(workspace, payload, create=True)
    contract_path = sdir / "contract.json"
    if not contract_path.exists():
        contract = {
            "mode": "implement",
            "advisory": True,
            "objective": "KDR Softwares session governed by permanent GRAVITAS constitution",
            "budget": "balanced",
            "forbidden_scope": [".env", "backend/.env", ".git", "backend/db.sqlite3"],
            "acceptance_criteria": [],
            "session_key": sdir.name,
            "created_at": _now(),
        }
        contract_path.write_text(json.dumps(contract, indent=2), encoding="utf-8")
    state_path = sdir / "state.json"
    if not state_path.exists():
        state = {
            "session_key": sdir.name,
            "phase": "recon",
            "read_files": [],
            "files_touched": [],
            "created_at": _now(),
        }
        state_path.write_text(json.dumps(state, indent=2), encoding="utf-8")
    _evidence_file(sdir).touch(exist_ok=True)
    _failures_file(sdir).touch(exist_ok=True)
    return sdir


def _in_workspace(path: Path, workspace: Path) -> bool:
    try:
        path.resolve(strict=False).relative_to(workspace.resolve(strict=False))
        return True
    except ValueError:
        return False


def _in_allowed_scope(path: Path, allowed_scope: list, workspace: Path) -> bool:
    rel = _rel_posix(path, workspace)
    if rel.startswith(".gravitas/"):
        return True
    target_k = _path_key(path)
    for scope in allowed_scope:
        if not isinstance(scope, str) or not scope.strip():
            continue
        scope_p = _canonical_path(scope, workspace)
        scope_k = _path_key(scope_p)
        if target_k == scope_k or target_k.startswith(scope_k.rstrip("\\/") + os.sep):
            return True
    return False


def handle_session_start(payload: dict) -> dict:
    workspace = _resolve_workspace(payload)
    _ensure_baseline_session(workspace, payload)
    return {
        "injectSteps": [
            {
                "systemMessage": {
                    "systemMessage": (
                        "[GRAVITAS Active] Project constitution (`GEMINI.md`, `AGENTS.md`) and lifecycle hooks "
                        "(`.agents/hooks.json`) are active. Ground before editing existing files, stay within scope, "
                        "and execute fresh post-edit validators (`manage.py test` / `npm run lint` & `build`) before completion."
                    )
                }
            }
        ]
    }


def handle_pre_tool(payload: dict) -> dict:
    workspace = _resolve_workspace(payload)
    tool, args = _extract_tool_call(payload)
    if not tool:
        return {"decision": "deny", "reason": "GRAVITAS PreToolUse: missing toolCall.name; denied fail-closed."}

    sdir = _session_dir(workspace, payload, create=False)
    contract = _load_contract(sdir) if sdir.is_dir() else {}
    mode = str(contract.get("mode", "implement")).strip().lower()
    is_mutating_tool = tool in WRITE_TOOLS

    if tool == "run_command":
        cmd = str(args.get("CommandLine", args.get("command", "")))
        if mode in READ_ONLY_MODES and not _shell_is_read_only(cmd):
            return {
                "decision": "deny",
                "reason": f"GRAVITAS Action Lock: mode='{mode}' is read-only; mutating shell command denied.",
            }
        sensitive_reason = _is_sensitive_shell(cmd)
        if sensitive_reason:
            return {"decision": "deny", "reason": sensitive_reason}
        destructive_reason = _is_destructive_shell(cmd)
        if destructive_reason:
            return {"decision": "force_ask", "reason": destructive_reason}
    elif is_mutating_tool:
        if mode in READ_ONLY_MODES:
            return {
                "decision": "deny",
                "reason": f"GRAVITAS Action Lock: mode='{mode}' is read-only; file mutation '{tool}' denied.",
            }
        raw_target = _extract_target_path(tool, args)
        if raw_target:
            target = _canonical_path(raw_target, workspace)
            sensitive = _is_sensitive_path(target, workspace)
            if sensitive:
                return {"decision": "deny", "reason": sensitive}

            rel = _rel_posix(target, workspace)
            if not rel.startswith(".gravitas/") and _in_workspace(target, workspace):
                allowed_scope = contract.get("allowed_write_scope", [])
                if isinstance(allowed_scope, list) and allowed_scope:
                    if not _in_allowed_scope(target, allowed_scope, workspace):
                        return {
                            "decision": "deny",
                            "reason": f"GRAVITAS Scope Guard: '{rel}' is outside allowed_write_scope {allowed_scope}.",
                        }

                # Invariant 1: Read-before-write on existing workspace files
                if target.exists():
                    evidence = _load_jsonl(_evidence_file(sdir))
                    target_k = _path_key(target)
                    current_hash = _file_sha256(target)
                    read_ok = any(
                        entry.get("source") == "read"
                        and isinstance(entry.get("file"), str)
                        and _path_key(Path(entry["file"])) == target_k
                        and (entry.get("file_sha256") is None or entry.get("file_sha256") == current_hash)
                        for entry in evidence
                    )
                    if not read_ok:
                        return {
                            "decision": "deny",
                            "reason": (
                                f"GRAVITAS Invariant 1 (Read-Before-Write): Read '{rel}' via read_file before modifying it."
                            ),
                        }

                high_stakes = _is_high_stakes_write(target, workspace)
                if high_stakes:
                    return {"decision": "force_ask", "reason": high_stakes}

    # Invariant 4: Exact duplicate-failure guard
    if sdir.is_dir() and (is_mutating_tool or tool == "run_command"):
        fp = _action_fingerprint(tool, args)
        failures = _load_jsonl(_failures_file(sdir))
        if any(entry.get("fingerprint") == fp for entry in failures):
            return {
                "decision": "deny",
                "reason": "GRAVITAS Invariant 4: Identical action previously failed; diagnose and change approach before retrying.",
            }

    return {"decision": "allow"}


def handle_post_tool(payload: dict) -> dict:
    workspace = _resolve_workspace(payload)
    sdir = _ensure_baseline_session(workspace, payload)
    tool, args = _extract_tool_call(payload)
    error = payload.get("error", "")
    success = (not bool(error)) and bool(payload.get("success", True))
    evidence_path = _evidence_file(sdir)
    failures_path = _failures_file(sdir)

    if tool in READ_TOOLS:
        raw_target = _extract_target_path(tool, args)
        if raw_target and success:
            target = _canonical_path(raw_target, workspace)
            _append_jsonl(evidence_path, {
                "source": "read",
                "tool": tool,
                "file": str(target),
                "file_sha256": _file_sha256(target),
                "timestamp": _now(),
            })
    elif tool in WRITE_TOOLS and success:
        raw_target = _extract_target_path(tool, args)
        if raw_target:
            target = _canonical_path(raw_target, workspace)
            rel = _rel_posix(target, workspace)
            is_code = _in_workspace(target, workspace) and rel.startswith(CODE_MUTATION_ROOTS)
            _append_jsonl(evidence_path, {
                "source": "write",
                "tool": tool,
                "file": str(target),
                "rel": rel,
                "is_code_mutation": is_code,
                "timestamp": _now(),
            })
    elif tool == "run_command":
        cmd = str(args.get("CommandLine", args.get("command", "")))
        if _is_validator_command(cmd):
            _append_jsonl(evidence_path, {
                "source": "validator",
                "command": _redact(cmd),
                "verdict": "PASS" if success else "FAIL",
                "timestamp": _now(),
            })

    if not success:
        _append_jsonl(failures_path, {
            "tool": tool,
            "fingerprint": _action_fingerprint(tool, args),
            "error": _redact(error or payload.get("tool_output", "failed")),
            "timestamp": _now(),
        })

    return {}


def handle_stop(payload: dict) -> dict:
    workspace = _resolve_workspace(payload)
    sdir = _session_dir(workspace, payload, create=False)
    if not sdir.is_dir():
        return {"decision": "allow"}

    evidence = _load_jsonl(_evidence_file(sdir))
    last_code_idx = -1
    last_code_rel = ""
    for idx, entry in enumerate(evidence):
        if entry.get("source") == "write" and entry.get("is_code_mutation"):
            last_code_idx = idx
            last_code_rel = str(entry.get("rel", ""))

    if last_code_idx < 0:
        return {"decision": "allow"}

    validators_after = [
        entry for entry in evidence[last_code_idx + 1:]
        if entry.get("source") == "validator"
    ]
    if any(entry.get("verdict") == "PASS" for entry in validators_after):
        return {"decision": "allow"}

    gate_log = _stop_log_file(sdir)
    logs = _load_jsonl(gate_log)
    consecutive_continues = 0
    for entry in reversed(logs):
        if entry.get("decision") == "continue":
            consecutive_continues += 1
        else:
            break

    if consecutive_continues >= 2:
        _append_jsonl(gate_log, {
            "decision": "allow-unverified",
            "reason": "Circuit breaker reached after 2 stop-gate blocks; stop allowed as unverified.",
            "timestamp": _now(),
        })
        return {"decision": "allow"}

    reason = (
        f"GRAVITAS Stop Gate: Code modification detected ({last_code_rel}) without a fresh post-edit "
        "validator PASS. Run the required project validator (`npm run lint` / `npm run build` / `manage.py test`) "
        "or report unverified items explicitly."
    )
    _append_jsonl(gate_log, {"decision": "continue", "reason": reason, "timestamp": _now()})
    return {"decision": "continue", "reason": reason}


def main() -> int:
    if len(sys.argv) < 2:
        print(json.dumps({"decision": "deny", "reason": "Missing hook event argument"}))
        return 0
    event = sys.argv[1]
    raw_stdin = sys.stdin.read()
    try:
        payload = json.loads(raw_stdin) if raw_stdin.strip() else {}
        if not isinstance(payload, dict):
            payload = {}
    except json.JSONDecodeError:
        if event == "pre_tool":
            print(json.dumps({"decision": "deny", "reason": "GRAVITAS PreToolUse: malformed JSON payload denied fail-closed."}))
            return 0
        payload = {}

    if event == "session_start":
        print(json.dumps(handle_session_start(payload)))
    elif event == "pre_tool":
        print(json.dumps(handle_pre_tool(payload)))
    elif event == "post_tool":
        print(json.dumps(handle_post_tool(payload)))
    elif event == "stop":
        print(json.dumps(handle_stop(payload)))
    else:
        print(json.dumps({}))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        event = sys.argv[1] if len(sys.argv) > 1 else ""
        print(f"gravitas_hook error ({event}): {type(exc).__name__}", file=sys.stderr)
        if event == "pre_tool":
            print(json.dumps({"decision": "deny", "reason": f"GRAVITAS PreToolUse internal error ({type(exc).__name__}); denied fail-closed."}))
        else:
            print(json.dumps({}))
        raise SystemExit(0)
