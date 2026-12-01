# KDR Admin & Backend API — Antigravity Engineering Constitution (GRAVITAS Permanent Default)

GRAVITAS is the **permanent default engineering discipline** for every Antigravity session, subagent, and workflow in `KDR Admin`.

## Canonical Skills & Rule Hierarchy

- **Core Discipline**: `.agents/skills/gravitas/SKILL.md`
- **High-Stakes Checkpoint**: `.agents/skills/gravitas-highstakes/SKILL.md` before migrations, deletions, auth/RBAC changes, `.github/` CI changes, or `deploy/` updates.
- **Stack Extensions**: `.agents/skills/gravitas-python/SKILL.md` (`backend/`) and `.agents/skills/gravitas-typescript/SKILL.md` (Admin frontend `src/`).
- **Mechanical Hooks**: `.agents/hooks.json` (`SessionStart`, `PreToolUse`, `PostToolUse`, `Stop`), storing session ledgers in gitignored `.gravitas/sessions/`.

## Strict Operating Protocol

1. **Reconnaissance First**: Read files, callers, schemas, and tests before modifying.
2. **Proportionate Planning**: Classify risk (`direct`, `compact`, `deep`, `replan`) before changes.
3. **Scoped Implementation**: Preserve `/api/v1/` backwards compatibility for external `KDR Landing` consumers.
4. **Fresh Verification Mandatory**: Run `backend/` checks + tests, root `npm run lint` / `npm run build` / `npm run test`, and `bash deploy/tests/test_receiver_security.sh` where Bash is available.
5. **Non-Negotiable Safety**: Never expose/commit `backend/.env`, `*.sqlite3`, private keys, or `.gravitas/`.
