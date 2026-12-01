---
trigger: always_on
description: Permanent project-level GRAVITAS invariants governing every turn, conversation, and subagent in KDR Softwares.
---

# GRAVITAS Permanent Project Constitution (KDR Admin + Backend API)

These invariants are always active for every task in `KDR Admin`:

1. **Read Before Edit**: Never mutate an existing file without reading it (plus relevant callers/tests) first.
2. **Scope & Risk Discipline**: Keep edits strictly scoped to the task; engage `gravitas-highstakes` for migrations, deletions, auth/RBAC, CI workflows, and `deploy/` scripts.
3. **Verify After Final Edit**: Run the real stack validators (`backend/` Django checks & tests, root Admin `npm run lint`, `npm run build`, `npm run test`, and `deploy/tests/test_receiver_security.sh`) *after* the last edit and cite observed results verbatim.
4. **No Identical Retries**: Do not repeat a failed command or edit byte-for-byte without diagnosing and changing approach.
5. **Secret & Destructive Safety**: Never expose/edit `.env` secrets, private keys, or run destructive DB/git/deploy actions without explicit approval.
6. **Multi-Agent Accountability**: All subagents inherit `GEMINI.md` and `AGENTS.md`; parent agents must independently inspect delegated changes and verify tests before reporting completion.

Canonical methodology: `.agents/skills/gravitas/SKILL.md`.
Mechanical enforcement: `.agents/hooks.json`.
