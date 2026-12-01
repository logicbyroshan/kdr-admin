# KDR Knowledge Intelligence & Sales Assistant — Research & Architecture

**Status:** Approved Engineering Architecture (Phase 1 & Phase 2 Deliverable)  
**Scope:** Enterprise Knowledge Management, Hybrid RAG Retrieval, Predefined Q&A Governance, Sales Enablement & Automated Evaluation across KDR Softwares (`CardFlow`, `VidyaFlow`, `PrintFlow`, `EazeFlow`, `Web Services`, and Internal Operations).

---

## 1. Phase 1 — Enterprise KM & AI Support Platform Benchmark Research

Before extending `backend/apps/km/`, ten leading Knowledge Management and AI customer/sales intelligence systems were analyzed against KDR Softwares' technical constraints (Django 5.2 + PostgreSQL 15 in production / SQLite in local dev, React 19 Admin Panel, RBAC capabilities, strict multi-product isolation, and Indian B2B sales workflows across English and Hinglish).

### 1.1 Comparative Platform Matrix

| Platform | Knowledge Architecture & Ingestion | Retrieval & AI Answering Model | Content Verification, Governance & Workflow | Key Patterns Applicable to KDR KM |
| :--- | :--- | :--- | :--- | :--- |
| **1. Intercom Fin AI** | Syncs Help Center articles, PDFs, public URLs, and structured snippets into isolated guidance boundaries. | Dual-stage custom retrieval (`fin-cx-retrieval`) + semantic reranker (`fin-cx-reranker`), explicit confidence threshold gating, and **Procedures** fallback/escalation when uncertain. | Strictly answers from verified guidance; marks low-confidence queries for human agent takeover. | **Adopt:** Two-stage Retrieval + Reranking, configurable `confidence_threshold`, explicit fallback ("What is known / What is missing / Escalate"), and procedure-bound pricing/objection answers. |
| **2. Zendesk Knowledge & AI Agents** | Modular articles + reusable **Macros** and intent-mapped **Use Cases** with strict brand separation. | Intent detection routes queries either to deterministic scripted **Answer Flows / Macros** or RAG fallback over approved articles. | Article verification status, scheduled review cycles, and failed-search "Content Cues" queues. | **Adopt:** Intent Classifier (`pricing`, `feature`, `comparison`, `troubleshooting`, `sales`, `objection`, `support`, `factual`) + Predefined Q&A (`KMPredefinedQA`) + 7 reusable `KMAnswerTemplate` structures. |
| **3. Salesforce Agentforce & Knowledge** | Structured Data Cloud objects + Knowledge Articles mapped to deterministic **Flows** and CRM context. | Hybrid keyword + vector search combined with **Topic Classification** and schema-enforced structured data binding. | Strict field-level authorization and approval states; separates pricing/entitlement records from free-text articles. | **Adopt:** Bind pricing dynamically from `KMPricingPlan` (single source of truth) rather than relying on stale prose pricing copies; enforce RBAC (`km.restricted`, `km.pricing.view`). |
| **4. Guru Knowledge Management** | Atomic **Knowledge Cards** enriched with synonyms, SME owners, and verification expiration dates. | Search + browser/assistant contextual surfacing filtered by collection and verification trust score. | Mandatory **SME Ownership**, **Verification Expiry (30/60/90 days)**, and duplicate/stale card detection. | **Adopt:** `owner`, `reviewer`, `last_verified_at`, `review_interval_days`, `next_review_due_at`, `expiry_date`, `synonyms`, and SME approval gating (`draft -> in_review -> approved`). |
| **5. Glean Enterprise Search** | Connector pipeline ingesting heterogeneous documents with unified metadata (source type, hierarchy, freshness, ACLs). | Hybrid lexical (BM25) + dense semantic embeddings + personalized/source-authority **RRF/rerank** scoring. | Permission-aware index filtering so restricted records never leak in retrieval or snippets. | **Adopt:** Pre-retrieval visibility/product ACL filtering + Source-of-Truth hierarchy weighting in reranking + Reciprocal Rank Fusion (`RRF`). |
| **6. Notion AI & Knowledge Management** | Hierarchical workspaces, database properties (status, owner, product tags), and Markdown blocks with heading breadcrumbs. | Heading-aware semantic chunking and Q&A grounded with inline page citations. | Database status filters (`Verified`, `Outdated`, `Draft`) and version history. | **Adopt:** Heading-breadcrumb & Markdown-table-preserving chunking + `KMRevision` audit trail. |
| **7. Confluence & Atlassian Rovo** | Structured **Spaces** per product/team, page trees, and Rovo custom agents scoped per product/purpose. | Teamwork Graph metadata + hybrid search with strict space/page-level permission enforcement. | Page approval workflows and stale-content analytics. | **Adopt:** Product-scoped isolation (`cardflow`, `vidyaflow`, `printflow`, `eazeflow`, `web_services`, `corporate`, `infrastructure`) with strict cross-product leakage protection. |
| **8. Freshdesk Freddy AI** | Solutions folders, canned responses, and Agent Studio workflow deflection metrics. | Deflection-oriented Q&A matching canned responses first, then document synthesis. | Automated knowledge-gap capture when deflection confidence drops. | **Adopt:** Predefined Q&A exact/fuzzy priority matching before free-form synthesis + automatic `KMUnansweredQuery` logging. |
| **9. Help Scout** | Simple Docs collections + Beacon contextual widget + "Improvements" queue driven by failed searches and negative ratings. | Fast search + article suggestions backed by query-to-gap workflow. | Direct 1-click **"Create draft from failed query / feedback"** loop without auto-publishing. | **Adopt:** 1-click **"Draft Q&A from Gap"** in Knowledge Gaps Admin tab (creates `draft` `KMPredefinedQA` requiring explicit review/approval). |
| **10. Microsoft Copilot Studio** | Grounded orchestration across structured Dataverse tables, web URLs, and uploaded documents with RBAC boundaries. | Orchestrator maps user utterances to Topics/Actions or Generative Answers with strict citation & escalation policies. | Admin analytics tracking escalation rate, abandoned turns, and topic accuracy. | **Adopt:** SSRF-safe **Website URL Ingestion**, **RAGAS-aligned Evaluation Suite**, and admin analytics tracking escalations & top objections. |

### 1.2 Modern Hybrid RAG & Evaluation Architecture Synthesis

1. **Hybrid Retrieval + Reciprocal Rank Fusion (RRF)**:
   - Dense/trigram similarity alone misses exact product codes, Indian rupee values (`₹4,999`, `₹3,999`), limits (`20 fields`, `10-up`), or command names; pure lexical SQL search misses paraphrases, Hinglish expressions (`"CardFlow me kitne admin ho sakte hai?"`), and typos (`"Cardflw"`, `"Vidyaflow fees"`).
   - Combining **PostgreSQL `SearchVector`/`SearchRank`** (falling back cleanly to **Python BM25** on SQLite in local dev/test), **Keyword TF matching**, and **Hashed Unigram/Bigram/Trigram Cosine Similarity** via **Reciprocal Rank Fusion** (`RRF(d) = sum(1 / (60 + rank_i(d)))`) produces stable scale-invariant fusion without brittle raw-score calibration.
2. **Multi-Factor Domain Reranking**:
   - Post-RRF reranking incorporates:
     - **Product Scope Match** (strong penalty if chunk belongs to an unrelated product unless cross-product comparison is intended),
     - **Intent Affinity** (pricing queries boost `pricing` chunks; objection queries boost `playbook` chunks; troubleshooting boosts `article`/`faq`),
     - **Source-of-Truth Hierarchy Rank (1–6)** (`1 = Verified production`, `2 = Approved docs`, `3 = Approved pricing/policy`, `4 = Verified source code`, `5 = Historical docs`, `6 = Unverified assumptions`),
     - **Verification Freshness** (verified & non-expired records outrank unverified or stale items).
3. **Predefined Q&A Priority & Answer Templates**:
   - Enterprise systems (Zendesk, Freshdesk, Intercom Fin) never let an LLM improvise pricing, roles, limits, or objection counters when an approved answer exists.
   - Matching approved `KMPredefinedQA` entries (via canonical phrasing, alternative phrasings, synonyms, and Hinglish normalization) takes priority and formats output through reusable `KMAnswerTemplate` layouts, optionally enriched with live `KMPricingPlan` tables and linked `KMArticle` citations.
4. **RAGAS-Inspired Continuous Evaluation**:
   - Automated quality measurement tracks **Retrieval Precision**, **Retrieval Recall**, **Answer Correctness**, **Citation Correctness**, **Hallucination Rate** (`0%` tolerance for invented numbers/prices/unreleased features presented as live), and **Median/P95 Latency** across 15 test categories.

### 1.3 Architectural Decisions: Adopt Now vs Reject / Defer

| Decision | Choice | Rationale |
| :--- | :--- | :--- |
| **PostgreSQL FTS + SQLite BM25 Dual-Backend** | **Adopt Now** | Uses native PostgreSQL `SearchVector`/`SearchRank` in production while staying 100% test-compatible with local SQLite CI/test runs. |
| **RRF Fusion (k=60) + Reranker** | **Adopt Now** | Eliminates raw score incompatibility between lexical rank, BM25, and cosine vectors without needing external GPU inference servers. |
| **Predefined Q&A + Answer Templates** | **Adopt Now** | Guarantees consistent, accurate answers for B2B sales, pricing, objections, and Hinglish variations. |
| **Explicit Conflict Registry (`KMConflictRecord`)** | **Adopt Now** | Prevents silent guessing when source code, marketing pages, and legacy KM docs disagree. |
| **Automatic Live LLM Re-writing of Pricing Numbers** | **Reject** | Pricing must always be rendered deterministically from `KMPricingPlan` (`is_current=True, is_active=True, approval_status='approved'`). |
| **Auto-Publishing Drafts Generated from Gaps** | **Reject** | Gap drafts must remain `draft` until reviewed/approved (`km.approve`) to prevent polluting verified knowledge. |
| **Heavy External Vector DB (Qdrant/Pinecone/Local LLM Weights)** | **Defer** | Current VPS hosts core Django + PostgreSQL + Mailserver + React apps on 8 GB RAM; storing deterministic embeddings in PostgreSQL + JSON + PG FTS delivers sub-100ms retrieval with zero infrastructure risk. |

---

## 2. Phase 2 — Repository & Product Knowledge Audit

### 2.1 Single Source-of-Truth Hierarchy (Enforced in Code & Content)

1. **Rank 1 — Verified Production Behavior** (live deployed runtime behavior & verified admin settings)
2. **Rank 2 — Approved Official Product Documentation** (`KMArticle` with `is_verified=True, approval_status='approved'`)
3. **Rank 3 — Approved Pricing, Plan & Policy Records** (`KMPricingPlan` with `is_current=True, is_active=True, approval_status='approved'`, `KMPredefinedQA` approved)
4. **Rank 4 — Verified Source Code & Technical Specs** (`CARDFLOW_DEPLOYMENT_CONTEXT.md`, Django models, `frontend/src/data/productThemes.ts`)
5. **Rank 5 — Historical / Superseded Documents** (`is_historical=True`, historical plans — shown only when explicitly queried with superseded warnings)
6. **Rank 6 — Unverified Drafts / Assumptions / Roadmap Blueprints** (never presented as released capabilities)

**Mandatory Conflict Rule:** Whenever sources at Ranks 1–4 disagree (e.g., CardFlow `models.py` code limits vs marketing copy), the system **MUST NOT silently pick one**, MUST create/maintain an open `KMConflictRecord`, and MUST inform users accurately when queried.

### 2.2 Authoritative Pricing Registry (`KMPricingPlan`)

Verified consistent across `backend/apps/km/management/commands/seed_marketing_km.py` and `frontend/src/data/productThemes.ts`:

| Product | Current Authoritative Plans | Key Commercial Terms | Historical / Superseded Notes |
| :--- | :--- | :--- | :--- |
| **CardFlow** | **Starter:** ₹499 + ₹4,999 one-time setup<br>**Professional:** ₹749 + ₹4,999 one-time setup<br>**Business:** ₹999 + ₹4,999 one-time setup | Multi-organization ID card platform; fixed ₹4,999 setup fee for base agency license & onboarding. | Older legacy pricing (₹999/mo standalone without structured tiers) marked `is_current=False` (`historical`). |
| **VidyaFlow** | **Starter:** ₹3,999 / year (0–500 students)<br>**Pro:** ₹6,999 / year (501–1,500 students)<br>**Enterprise:** ₹9,999 / year (1,500+ students) | Annual school ERP subscription; supports School Website + VidyaFlow bundled onboarding. | Historical ₹499/mo pricing marked `historical`. |
| **PrintFlow** | **Silver:** ₹49 (Single operator, quick proof/print)<br>**Gold:** ₹69 (Enhanced batch imposition & barcode/QR)<br>**Platinum:** ₹99 (Full multi-operator commercial studio) | Ultra-accessible commercial print workflow for editable PDF field mapping & PVC sheet generation. | Never quote unverified multi-year enterprise retainers. |
| **EazeFlow** | **Starter:** ₹49 (30 utility tools, Web)<br>**Pro:** ₹99 (75 utility tools, Web + Windows)<br>**Premium:** ₹149 (100+ tools, Offline Windows workstation) | Includes bundle/first-year promotional eligibility subject to KDR active promo policy. | Free tier limits apply only to verified eligible/promotional scopes. |
| **Web Services** | **Custom Milestone Quotation** | Business websites, school websites, domain + VPS hosting + SSL + maintenance contracts. | No invented fixed package price without scoping. |

### 2.3 Product Intelligence Audit & Verified Conflict Registry

| Product | Verified Strengths & Current Capabilities | Discrepancies / Conflicts Flagged for `KMConflictRecord` | Critical Ground-Truth Boundaries |
| :--- | :--- | :--- | :--- |
| **CardFlow** | Multi-organization hierarchy, dynamic table builder, CSV/XLSX/DOCX import, photo matching & Biometric Photo QA Studio, 6-stage lifecycle (`Pending -> Verified -> Approved -> Downloaded/Printed -> Pool -> Reprint`), public collection link portal, ZIP photo bundles, PrintFlow-compatible export. | **Conflict CF-01 (Table & Manager Limits):** Marketing specs (`productThemes.ts` & legacy `seed_km.py`) state **30 fields/table**, **5,000 rows/table**, and **10 Admins/org**, whereas verified CardFlow v2 source (`CARDFLOW_DEPLOYMENT_CONTEXT.md` citing `tables/models.py:181` & `organisation/models.py:364`) enforces **20 fields max per table** and **5 managers max per organization** (1 Prime Manager + up to 4 Super Managers) with 100 Assistants/manager.<br>**Conflict CF-02 (Architecture Delivery):** Legacy KM describes Desktop + Android companion app, while CardFlow v2 architecture (`CARDFLOW_DEPLOYMENT_CONTEXT.md`) is a Django 5.2 ASGI + React 19 SaaS Web App with `desktop_app/`, `mobile_api/`, and `web_app/` companion endpoints. | Never claim Excel alone matches CardFlow's multi-org photo matching, field collection QA, assistant quotas, and 6-stage reprint tracking; never cite `.benchmarks/` (empty directory) as real load-test results; never claim Azure Blob Storage (uses local disk + Nginx `X-Accel-Redirect`). |
| **VidyaFlow** | **Released / Core Live:** Student Information System (SIS), Attendance + SMS/WhatsApp absence alerts, Fee Management & Counter POS with QR receipt verification, CBSE Examination & Grading Engine. | **Conflict VF-01 (Released vs Roadmap Scope):** Marketing/product overview copy references broad "30 modules / 180+ submodules / 1,000+ features" ERP blueprint; verified engineering specs clearly segregate Core SIS + Attendance + Fee POS + CBSE Exams as **Released**, AI Teacher Assistant & RFID Gate Attendance as **Roadmap/Planned**, and extended sub-modules as **Phased Delivery**. | Must ALWAYS distinguish Released modules from In-Development / Planned Roadmap modules in customer answers. |
| **PrintFlow** | Editable PDF master template auto-field detection, CSV/CardFlow data binding, dynamic QR/Barcode generation, single proofs, 10-up / 25-up PVC sheet imposition, duplex alignment. | **Conflict PF-01 (Platform Packaging):** Ensure PrintFlow stays clearly positioned as PDF field-mapping + print imposition (downstream of CardFlow data collection, not a replacement for CardFlow's multi-school CRM/field collection). | Requires editable PDF templates (AcroForm fields or selectable vector layout) — scanned flat raster images/JPGs require editable vector/PDF preparation before field auto-mapping. |
| **EazeFlow** | High-speed document, PDF, image compression (exact KB targeting), Passport Photo Studio, quantization/resize utilities across Web + Windows Offline (`Pro`/`Premium`). | **Conflict EF-01 (Tool Count & Free-Year Eligibility):** Ensure Starter (`30 tools`), Pro (`75 tools`), and Premium (`100+ tools, Offline`) match `KMPricingPlan`; clarify free first-year access is strictly for eligible bundle/promotional onboarding, not unconditional lifetime free access for Premium offline. | Always distinguish Web tools vs Windows Desktop offline availability by tier. |
| **Web Services** | Custom business & school websites, e-commerce/CSC portals, domain & DNS setup, SSL/Nginx hardening, ongoing maintenance retainers, School Website + VidyaFlow bundle. | No price conflict (always Milestone Quotation), but requires clear boundaries on domain ownership handover, revision rounds, and typical 1–4 week delivery timelines depending on scope. | Never quote fixed arbitrary rupee fees for custom websites without scoping requirements. |

---

## 3. Target System Architecture

```
User Query (EN / Hinglish / Typos)
  │
  ▼
[1. Language Detection + Hinglish Normalization + Domain Synonym Expansion]
  │
  ▼
[2. Intent Classifier] ──► pricing | feature | comparison | troubleshooting | sales | objection | support | factual
  │
  ├──► (Stage A) Predefined Q&A Matcher (`KMPredefinedQA` approved entries: exact / phrasing / fuzzy token similarity)
  │         └── Match >= 0.72? ──► Assemble via `KMAnswerTemplate` + live `KMPricingPlan` + Citations
  │
  └──► (Stage B) Hybrid Dual-Backend Retrieval (`KMKnowledgeChunk`, ACL & Product-Scoped)
            ├── Track 1: PostgreSQL `SearchVector` + `SearchRank` (SQLite BM25 fallback)
            ├── Track 2: Exact Keyword & Synonym TF Score
            └── Track 3: Hashed Character-Trigram / Bigram Cosine Similarity
                    │
                    ▼
          [Reciprocal Rank Fusion (RRF, k=60)]
                    │
                    ▼
          [Domain Reranker: Product Affinity + Intent Affinity + Truth Rank + Verification Freshness]
                    │
                    ▼
          [Confidence Gate (`KMAIConfig.confidence_threshold`)]
            ├── Below Threshold? ──► Structured Escalation (`what is known / what is missing / escalate`) + Log `KMUnansweredQuery`
            └── Above Threshold? ──► Template Assembly / Grounded LLM Synthesis + Conflict Disclosure + Citations
```

### 3.1 Ingestion, Chunking & Contradiction Detection Pipeline

- **Supported Sources:** Plain Text, Markdown, JSON, CSV, DOCX, PDF, HTML, and **SSRF-Validated Website URL Ingestion** (blocks loopback/private/link-local IPs, resolves DNS safely, extracts clean headings + sections + tables).
- **Heading-Breadcrumb Semantic Chunking:** Chunks preserve hierarchical Markdown headings (`Section > Subsection`) and keep Markdown tables intact rather than splitting mid-row.
- **Duplicate & Contradiction Check on Upload/Save:**
  - Computes cosine similarity against existing chunks for the same product (`> 0.85` flags potential duplicate).
  - Extracts rupee figures (`₹...`), plan durations, and numeric limits (`fields`, `admins`, `managers`, `rows`) and compares against verified `KMPricingPlan` / `KMArticle` records — automatically logging a `KMConflictRecord` for admin review rather than silently overwriting facts.

### 3.2 Governance, Approval & Analytics Loop

1. **Zero Auto-Publish Policy:** Uploaded URLs/documents, gap-generated Q&A drafts (`/gaps/<id>/draft-qa/`), and edited pricing records enter as `draft` until an authorized reviewer (`km.approve` / `km.pricing.approve`) approves them.
2. **Closed-Loop Knowledge Improvement:** Unanswered queries + negative user feedback (`downvote`) + escalations surface in Knowledge Gaps & Analytics with 1-click **Draft Q&A** and **Create Knowledge Record** workflows.
3. **Automated 15-Category Evaluation (`manage.py evaluate_km`):** Evaluates retrieval precision/recall, answer accuracy, citation coverage, zero-hallucination verification, latency, Hinglish handling, typo tolerance, conflict disclosure, and sales objection readiness before every release.
