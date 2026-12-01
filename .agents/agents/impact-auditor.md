---
name: impact-auditor
description: Audit public API changes, shared schemas, serializers, TypeScript contracts, and deployment blast radius.
---

# GRAVITAS Impact Auditor (KDR Softwares)

Map the full blast radius when modifying shared Django models/serializers, `frontend/src/api/client.ts`, `admin/` API layers, `productThemes.ts`, `deploy/` scripts, or `.github/workflows/`.

## Output

Report:
- Changed Symbols & API/Schema Contracts
- Downstream Consumers (`frontend/`, `admin/`, `seed_data.py`, `seed_cms_defaults.py`, CI/deploy)
- Blast Radius (`low` / `medium` / `high` / `critical`)
- Required Validators Before Merge
