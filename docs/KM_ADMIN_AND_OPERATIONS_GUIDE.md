# KDR Knowledge Management & Sales Intelligence — Admin & Operations Guide

## 1. Architecture Summary

The KDR Knowledge Intelligence platform combines:
- **PostgreSQL Full-Text Search (`SearchVector`/`SearchRank`)** in production (with automatic IDF-weighted **BM25** fallback in local SQLite dev/test environments),
- **Synonym & Hinglish-Normalized Keyword Matching**, and
- **Character-Trigram/Bigram Semantic Vector Similarity**,

fused via **Reciprocal Rank Fusion (`RRF`, `k=60`)** and reranked by **Product Affinity**, **Query Intent**, **Source-of-Truth Hierarchy (Ranks 1–6)**, and **Verification Status**.

Approved entries in **`KMPredefinedQA`** take deterministic priority and render through 7 structured **`KMAnswerTemplate`** formats, pulling live pricing dynamically from **`KMPricingPlan`** and surfacing open contradictions from **`KMConflictRecord`** instead of silently hiding conflicts.

---

## 2. Managing Knowledge Safely

### 2.1 Creating or Editing Articles & Guides
1. Navigate to **Knowledge Management -> Product Knowledge -> Create Knowledge Record** (or edit an existing record).
2. Assign the exact `product_slug` (`cardflow`, `vidyaflow`, `printflow`, `eazeflow`, `web_services`, `corporate`, `infrastructure`), `record_type`, `visibility`, `synonyms`, and `source_hierarchy_rank`.
3. Save as **Draft**, review in **In Review**, verify (`verify`), and explicitly click **Publish** (`km.publish` / `km.approve`).
4. Publishing automatically runs conflict detection (`detect_knowledge_conflicts_for_text`) and re-indexes only the affected article (`reindex_single_article`).

### 2.2 Uploading Files & Ingesting Website URLs
- Supported formats: `.pdf`, `.docx`, `.xlsx`, `.csv`, `.txt`, `.md`, `.html`, `.htm`, and public HTTP(S) URLs.
- Website ingestion uses SSRF validation (`validate_public_ingestion_url`) blocking loopback, link-local, and private network targets.
- **Zero Auto-Publish Gate:** Uploaded files and ingested URLs always enter as `in_review` drafts. An authorized admin must inspect extracted Markdown, check flagged conflicts, and click **Approve & Publish to Knowledge**.

### 2.3 Curated Q&A Bank (`KMPredefinedQA`) & Answer Templates (`KMAnswerTemplate`)
- **Q&A Bank tab:** Add canonical questions, alternative phrasings, Hinglish variants (`hi_en`), synonyms, concise `short_answer`, and thorough `detailed_answer`. New entries save as `draft` until explicitly approved (`Approve`).
- **Templates tab:** Seven structured Markdown templates govern `factual`, `feature`, `pricing`, `comparison`, `troubleshooting`, `sales`, and `objection` responses.

### 2.4 Updating Official Pricing (`KMPricingPlan`)
- **Never** hardcode pricing tables inside Python modules or scatter inconsistent prices across guides.
- Manage active plans strictly under **Pricing & Plans**. To supersede an old price cleanly, mark the old plan `is_current=False` (`historical`) and approve the updated plan (`is_current=True, is_active=True, approval_status='approved'`).

### 2.5 Resolving Conflicts (`KMConflictRecord`)
- Open the **Conflicts** tab whenever the system flags `limit_mismatch`, `pricing_mismatch`, `feature_status_mismatch`, or `duplicate_overlap`.
- Review **Source A** vs **Source B** along with their Hierarchy Ranks and **Recommended Truth**, align the canonical documentation or code specification, and click **Resolve** or **Dismiss**.

### 2.6 Knowledge Gaps & Closed-Loop Improvement
- Queries falling below `KMAIConfig.confidence_threshold` (default `0.42`) or receiving negative thumbs-down feedback appear automatically under **Knowledge Gaps**.
- Click **Draft Q&A (Approval Gate)** to convert a gap into a `draft` entry in the Q&A Bank, complete the verified answer, and have an approver click **Approve**.

---

## 3. Running Evaluation Benchmarks

### CLI Benchmark
Run the 15-category RAGAS-aligned evaluation benchmark locally:
```bash
backend\venv\Scripts\python.exe backend\manage.py evaluate_km
```
Add `--json` for full per-case diagnostics.

### Admin Panel Benchmark
Under **Knowledge Management -> Knowledge Dashboard**, click **Run 15-Category Benchmark** (`POST /api/v1/panel/km/evaluate/`). Target acceptance gates:
- **Hallucination Rate:** `0.0%`
- **Answer Correctness:** `>= 95%`
- **Citation Coverage:** `100%` on grounded queries

---

## 4. Local & Production Rollout Checklist (Manual Approval Required for Production)

> **CRITICAL PRODUCTION RULE:** Do NOT execute database migrations or data seeds automatically on production without explicit authorization.

### Local Verification Sequence (Windows PowerShell)
```powershell
backend\venv\Scripts\python.exe backend\manage.py migrate
backend\venv\Scripts\python.exe backend\manage.py seed_km
backend\venv\Scripts\python.exe backend\manage.py seed_marketing_km
backend\venv\Scripts\python.exe backend\manage.py seed_km_intelligence
backend\venv\Scripts\python.exe backend\manage.py evaluate_km
backend\venv\Scripts\python.exe backend\manage.py test apps.km apps.mail apps.panel_auth apps.cms apps.enquiries
```

### Production Rollout Sequence (When Authorized)
1. Merge verified `dev` commit into deployment branch and pull on VPS (`/projects/apps/kdr`).
2. Inspect pending migrations: `python manage.py showmigrations km`.
3. Apply migration safely: `python manage.py migrate km`.
4. Seed new templates, Q&As, playbooks, and conflict records idempotently:
   `python manage.py seed_km_intelligence`
5. Verify index and benchmark:
   `python manage.py evaluate_km`
6. Build & publish updated `admin` bundle (`npm run build`), then gracefully reload Gunicorn (`sudo systemctl reload ...`).
