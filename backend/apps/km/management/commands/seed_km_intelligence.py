"""
Seeds enterprise Knowledge Intelligence records for KDR Softwares:
- 7 Reusable Answer Templates (KMAnswerTemplate)
- 65+ Approved Predefined Q&As across English & Hinglish (KMPredefinedQA)
- 12+ Sales & Objection Handling Playbooks (KMArticle + KMSalesPlaybook)
- Product Deep-Dive Governance Articles (VidyaFlow Released vs Roadmap, PrintFlow Editable PDF, EazeFlow Offline/Promo, Web Services Handover)
- Explicit Conflict Registry Entries (KMConflictRecord) preserving single-source-of-truth integrity.

Idempotent: safe to run repeatedly.
"""

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.km.models import (
    KMAIConfig,
    KMAnswerTemplate,
    KMArticle,
    KMCollection,
    KMConflictRecord,
    KMPredefinedQA,
    KMSalesPlaybook,
)
from apps.km.rag_engine import rebuild_km_index


TEMPLATES = [
    {
        'slug': 'tpl-factual',
        'name': 'Factual Product Explanation',
        'intent': 'factual',
        'description': 'Clear overview, verified scope, technical limits, and grounded sources.',
        'structure_markdown': (
            '## {title}\n\n'
            '{short_answer}\n\n'
            '### Verified Details\n'
            '{detailed_answer}\n'
            '{conflict_notice}\n'
            '{sources_block}'
        ),
        'required_sections': ['summary', 'verified_details', 'sources'],
        'forbidden_claims': ['unreleased features as live', 'invented limits'],
    },
    {
        'slug': 'tpl-feature',
        'name': 'Feature Availability & Limits',
        'intent': 'feature',
        'description': 'Separates Currently Available capabilities from Planned Roadmap and tier eligibility.',
        'structure_markdown': (
            '## {title}\n\n'
            '{short_answer}\n\n'
            '### Feature Availability & Boundaries\n'
            '{detailed_answer}\n'
            '{conflict_notice}\n'
            '{sources_block}'
        ),
        'required_sections': ['availability_status', 'plan_eligibility', 'limitations'],
        'forbidden_claims': ['presenting planned modules as available'],
    },
    {
        'slug': 'tpl-pricing',
        'name': 'Commercial Pricing & Plans',
        'intent': 'pricing',
        'description': 'Renders live authoritative pricing table from KMPricingPlan with billing, setup, and limits.',
        'structure_markdown': (
            '## {title}\n\n'
            '{short_answer}\n\n'
            '{pricing_table}\n\n'
            '### Commercial Notes & Eligibility\n'
            '{detailed_answer}\n'
            '{conflict_notice}\n'
            '{sources_block}'
        ),
        'required_sections': ['live_pricing_table', 'setup_and_billing', 'sources'],
        'forbidden_claims': ['invented discounts', 'quoting historical prices as current'],
    },
    {
        'slug': 'tpl-comparison',
        'name': 'Comparison & Cross-Sell Matrix',
        'intent': 'comparison',
        'description': 'Side-by-side comparison clarifying workflow handoff, target buyers, and combined value.',
        'structure_markdown': (
            '## {title}\n\n'
            '{short_answer}\n\n'
            '{detailed_answer}\n'
            '{pricing_table}\n'
            '{conflict_notice}\n'
            '{sources_block}'
        ),
        'required_sections': ['comparison_matrix', 'best_fit_recommendation'],
        'forbidden_claims': ['unverified competitor benchmarks'],
    },
    {
        'slug': 'tpl-troubleshooting',
        'name': 'Troubleshooting & Configuration Runbook',
        'intent': 'troubleshooting',
        'description': 'Ordered diagnostic checks, root cause explanation, and escalation triggers.',
        'structure_markdown': (
            '## {title}\n\n'
            '{short_answer}\n\n'
            '### Step-by-Step Resolution\n'
            '{detailed_answer}\n'
            '{conflict_notice}\n'
            '{sources_block}'
        ),
        'required_sections': ['root_cause', 'resolution_steps', 'when_to_escalate'],
        'forbidden_claims': ['destructive server commands'],
    },
    {
        'slug': 'tpl-sales',
        'name': 'Sales Pitch & Demo Positioning',
        'intent': 'sales',
        'description': 'Buyer pain alignment, verified proof points, pricing positioning, and concrete next step.',
        'structure_markdown': (
            '## {title}\n\n'
            '**Executive Summary:** {short_answer}\n\n'
            '### Sales Positioning & Value Breakdown\n'
            '{detailed_answer}\n'
            '{pricing_table}\n'
            '{conflict_notice}\n'
            '{sources_block}'
        ),
        'required_sections': ['value_proposition', 'verified_proof', 'next_step'],
        'forbidden_claims': ['unapproved custom pricing promises'],
    },
    {
        'slug': 'tpl-objection',
        'name': 'Sales Objection Counter',
        'intent': 'objection',
        'description': 'Acknowledge customer concern, reframe with verified operational facts, and close with ROI/next step.',
        'structure_markdown': (
            '## {title}\n\n'
            '**Core Counter:** {short_answer}\n\n'
            '### Recommended Sales Response\n'
            '{detailed_answer}\n'
            '{pricing_table}\n'
            '{conflict_notice}\n'
            '{sources_block}'
        ),
        'required_sections': ['acknowledge', 'evidence_reframe', 'next_step'],
        'forbidden_claims': ['disparaging competitors falsely', 'fabricating guarantees'],
    },
]


CONFLICTS = [
    {
        'title': 'CardFlow Table Field Limit: 20 Fields (Verified Code) vs 30 Fields (Marketing & Legacy KM)',
        'product_slug': 'cardflow',
        'conflict_type': 'limit_mismatch',
        'field_or_topic': 'Max dynamic columns / fields per data table',
        'source_a_label': 'CARDFLOW_DEPLOYMENT_CONTEXT.md (tables/models.py:181)',
        'source_a_value': 'Maximum 20 custom fields per table enforced in CardFlow v2 Django backend.',
        'source_a_rank': 4,
        'source_b_label': 'Marketing productThemes.ts & legacy seed_km.py',
        'source_b_value': 'States up to 30 fields per table and 5,000 rows per table.',
        'source_b_rank': 2,
        'severity': 'high',
        'recommended_truth': 'Quote 20 fields/table from verified CardFlow v2 code until marketing specs or backend limit are unified by Product Management.',
    },
    {
        'title': 'CardFlow Organization Manager Cap: 5 Managers Max (Code) vs 10 Admins (Marketing & Legacy KM)',
        'product_slug': 'cardflow',
        'conflict_type': 'limit_mismatch',
        'field_or_topic': 'Maximum delegated admins/managers per organization',
        'source_a_label': 'CARDFLOW_DEPLOYMENT_CONTEXT.md (organisation/models.py:364)',
        'source_a_value': 'max_managers = 5 per organization (1 Prime Manager + up to 4 Super Managers), with up to 100 Assistants per manager.',
        'source_a_rank': 4,
        'source_b_label': 'seed_km.py & productThemes.ts',
        'source_b_value': 'Describes up to 10 Admins per organization and Owner/Admin/Assistant 3-tier hierarchy.',
        'source_b_rank': 2,
        'severity': 'high',
        'recommended_truth': 'CardFlow v2 production code enforces 5 managers max per org (1 Prime + 4 Super) and 9 internal RBAC roles; disclose discrepancy during enterprise sizing calls.',
    },
    {
        'title': 'CardFlow Delivery Model: Django 5.2 ASGI SaaS Web + Companion APIs vs Desktop + Android Framing',
        'product_slug': 'cardflow',
        'conflict_type': 'factual_contradiction',
        'field_or_topic': 'Primary runtime architecture (Web SaaS vs Desktop/Android)',
        'source_a_label': 'CARDFLOW_DEPLOYMENT_CONTEXT.md (Backend & React 19 SPA)',
        'source_a_value': 'Web SaaS (Django 5.2 ASGI + React 19 + Channels + Celery) plus dedicated REST endpoints desktop_app/, mobile_api/, and web_app/.',
        'source_a_rank': 4,
        'source_b_label': 'Marketing Plan Copy (productThemes.ts)',
        'source_b_value': 'Highlights Electron Desktop App + Android mobile companion alongside SaaS plans.',
        'source_b_rank': 2,
        'severity': 'medium',
        'recommended_truth': 'Core platform runs as a browser-accessible Web SaaS backed by Django ASGI, with desktop_app and mobile_api endpoints supporting companion tools.',
    },
    {
        'title': 'VidyaFlow Module Scope: 4 Released Core Modules vs 30-Module Long-Term ERP Blueprint',
        'product_slug': 'vidyaflow',
        'conflict_type': 'feature_status_mismatch',
        'field_or_topic': 'Live implemented modules vs roadmap expansion',
        'source_a_label': 'seed_km.py Implemented vs Roadmap Spec',
        'source_a_value': 'Confirmed Live: Student Information System (SIS), Attendance + SMS/WhatsApp alerts, Fee POS with QR receipts, CBSE Examination & Grading. Planned: AI Teacher Assistant, RFID Gate Attendance.',
        'source_a_rank': 2,
        'source_b_label': 'Broad ERP Marketing Positioning (30 modules / 180+ submodules / 1000+ features)',
        'source_b_value': 'Describes VidyaFlow as a comprehensive 30-module institutional ERP vision.',
        'source_b_rank': 6,
        'severity': 'high',
        'recommended_truth': 'Always separate the 4 currently released core modules from in-development / roadmap modules so buyers receive 100% honest delivery expectations.',
    },
    {
        'title': 'CardFlow Scale Testing: Empty .benchmarks Directory vs 200k-Card Load Assumptions',
        'product_slug': 'cardflow',
        'conflict_type': 'factual_contradiction',
        'field_or_topic': 'Verified load-test metrics',
        'source_a_label': 'CARDFLOW_DEPLOYMENT_CONTEXT.md (.benchmarks check)',
        'source_a_value': 'The .benchmarks/ directory is empty; 200k cards / 140 concurrent assistants are unverified test-plan assumptions, not executed benchmark metrics.',
        'source_a_rank': 4,
        'source_b_label': 'Informal internal capacity claims',
        'source_b_value': 'Occasionally cites 200,000 cards / 140 concurrent assistants as measured load.',
        'source_b_rank': 6,
        'severity': 'medium',
        'recommended_truth': 'Never cite unexecuted benchmark figures as tested SLAs; state clearly that formal load testing is pending.',
    },
]


NEW_ARTICLES = [
    {
        'slug': 'vidyaflow-released-vs-roadmap-truth-guide',
        'title': 'VidyaFlow — Released Modules vs In-Development & Planned Roadmap',
        'summary': 'Authoritative boundary separating live released VidyaFlow modules from upcoming roadmap capabilities.',
        'collection_slug': 'products-overview',
        'record_type': 'product_overview',
        'product_slug': 'vidyaflow',
        'synonyms': ['vidya flow', 'school erp modules', 'released features', 'roadmap'],
        'customer_audience': 'Schools, Principals, Sales Team',
        'source_name': 'KDR Product Governance Registry',
        'source_hierarchy_rank': 2,
        'content': """# VidyaFlow — Released vs Roadmap Feature Matrix

When presenting VidyaFlow to school principals and trustees, **always distinguish released capabilities from roadmap milestones**.

## Currently Released & Production-Ready Modules
1. **Student Information System (SIS)**: Full student profiles, admission records, parent/guardian contacts, blood group, transport mapping, and document vault.
2. **Attendance & Instant Absence Alerts**: Teacher mobile/panel attendance marking triggering automated SMS/WhatsApp notifications to parents.
3. **Fee Management & Counter POS**: Multi-head fee structures (Tuition, Transport, Lab, Annual), ledger tracking, and instant QR-verified receipts at the school counter.
4. **CBSE Examination & Grading Engine**: Term assessments, half-yearly & annual marks entry, CBSE grading computation, and formatted report card outputs.

## Planned / Phased Roadmap Modules (Not Yet Generally Released)
- **AI Teacher Assistant**: Automated lesson plan generation and teacher productivity workflows (Planned).
- **RFID Automated Gate Attendance**: Hardware gate reader integration for instant arrival/departure logs (Planned).
- **Extended 30-Module / 180+ Submodule Institutional Suite**: Extended library, hostel, inventory, payroll, and analytics modules delivered in phased rollout schedules — confirm timeline with Engineering before quoting go-live dates.
""",
    },
    {
        'slug': 'printflow-editable-pdf-preparation-guide',
        'title': 'PrintFlow — Editable PDF Template Rules & 10-Up / 25-Up PVC Workflow',
        'summary': 'Technical guide explaining editable PDF requirements, vector/AcroForm field detection, and imposition output.',
        'collection_slug': 'products-overview',
        'record_type': 'guide',
        'product_slug': 'printflow',
        'synonyms': ['print flow', 'editable pdf', 'acroform', 'coreldraw pdf', '10 up', '25 up'],
        'customer_audience': 'Print Shops, CorelDRAW Designers, ID Operators',
        'source_name': 'PrintFlow Technical Spec',
        'source_hierarchy_rank': 2,
        'content': """# PrintFlow — Editable PDF Preparation & Imposition Guide

## Master Template Requirement
PrintFlow detects fields inside an **editable PDF master design** exported with preserved text/AcroForm/vector layers (for example exported cleanly from CorelDRAW or Illustrator).
- **What Works Directly:** Editable PDFs containing distinct selectable text placeholders or form fields (`Name`, `Class`, `Roll No`, `Photo Box`).
- **Limitation (Important):** Flattened raster images, scanned JPG/PNG templates, or outlined/curved text PDFs **cannot** be auto-mapped as editable fields without adding selectable placeholders first.

## Production Workflow
1. Upload the editable master PDF template (front + optional back design).
2. Map detected template fields to CSV columns or a verified CardFlow export bundle (`CSV + ZIP portraits`).
3. Configure dynamic **QR codes or Barcodes** bound to unique student/employee IDs.
4. Generate either **single high-resolution proofs** for school approval or **10-up / 25-up PVC sheet imposition** with duplex back-side alignment.
""",
    },
    {
        'slug': 'eazeflow-offline-bundle-eligibility-policy',
        'title': 'EazeFlow — Utility Tools, Windows Offline Mode & Bundle Eligibility',
        'summary': 'Clarifies EazeFlow Starter/Pro/Premium tool coverage, offline Windows capability, and promotional free-year rules.',
        'collection_slug': 'products-overview',
        'record_type': 'offer',
        'product_slug': 'eazeflow',
        'synonyms': ['eaze flow', 'passport photo', 'image compressor', 'offline windows', 'free offer'],
        'customer_audience': 'CSC Centers, Photo Studios, Schools, Print Operators',
        'source_name': 'EazeFlow Commercial Policy',
        'source_hierarchy_rank': 3,
        'content': """# EazeFlow — Plan Boundaries, Offline Mode & Promotional Policy

## Plan Capability Boundaries
- **Starter (₹49):** 30 browser-based document, PDF, and image compression tools. Online access only.
- **Pro (₹99):** 75 tools across Web + Windows Desktop client for daily studio/CSC throughput.
- **Premium (₹149):** 100+ tools including **Full Offline Windows Workstation Mode** + Passport Photo Studio + Exact-KB target compression & batch quantization.

## Free First-Year / Bundle Eligibility Clarification
- KDR periodically includes first-year EazeFlow promotional access as part of **qualifying bundle packages** (such as School Website + VidyaFlow bundles or verified agency onboarding campaigns).
- EazeFlow Premium's standalone offline workstation license is **not** unconditionally free forever outside an active verified bundle or promotional term. Always check customer bundle eligibility before promising a ₹0 waiver.
""",
    },
    {
        'slug': 'web-services-scope-domain-handover-policy',
        'title': 'KDR Web Services — Milestone Scoping, Domain Handover & Maintenance',
        'summary': 'Authoritative delivery framework covering milestone quotes, 1-4 week timelines, client asset ownership, and maintenance.',
        'collection_slug': 'products-overview',
        'record_type': 'sop',
        'product_slug': 'web_services',
        'synonyms': ['website pricing', 'domain ownership', 'ssl hosting', 'school website bundle', 'timeline'],
        'customer_audience': 'Schools, SMBs, Coaching Institutes, Sales Team',
        'source_name': 'KDR Web Services SOP',
        'source_hierarchy_rank': 2,
        'content': """# KDR Web Services — Commercial Scoping, Timelines & Handover

## How Pricing Works
- KDR Web Services operates strictly on **Custom Milestone Quotations** tailored to page count, dynamic forms, CMS requirements, portal integrations, and hosting tier. Never quote arbitrary flat rupee packages without collecting scope first.
- **School Bundle Option:** Schools adopting VidyaFlow can bundle their institutional website (`Admission Forms`, `Notice Board`, `Mandatory Public Disclosure`, `Gallery`) alongside VidyaFlow ERP onboarding.

## Delivery Timelines & Ownership
- **Typical Delivery:** 1–2 weeks for standard brochure/school sites; 3–4+ weeks for custom multi-portal or e-commerce builds after content approval.
- **Domain & Asset Ownership:** Domains registered or connected under client billing remain owned by the customer organization; KDR manages DNS, Cloudflare CDN, TLS/SSL certificates, and VPS deployment transparently during active contracts and hands over credentials cleanly upon request/settlement.
- **Maintenance Retainers:** Cover security patches, uptime monitoring, SSL renewal, backups, and minor content updates.
""",
    },
]


OBJECTION_ARTICLES = [
    {
        'slug': 'objection-cardflow-vs-excel',
        'title': 'Objection: "CardFlow is just like Excel / Google Sheets — why should we pay?"',
        'summary': 'Proven sales counter explaining CardFlow photo-linking, Biometric QA, assistant quotas, public links, and 6-stage tracking.',
        'product_slug': 'cardflow',
        'objection_text': 'CardFlow is just like Excel or Google Sheets, why pay ₹4,999 setup plus subscription?',
        'recommended_response': (
            'Excel stores text cells well, but commercial ID card agencies lose hours fixing mismatched student photos, missing signatures, and WhatsApp photo chaos. '
            'CardFlow combines spreadsheet-style tables with **automated photo matching & Biometric Photo QA**, **delegated organization workspaces**, **public student collection links**, '
            '**100-assistant quota governance**, and a **6-stage production lifecycle (Pending -> Verified -> Approved -> Printed -> Pool -> Reprint)** plus direct **PrintFlow ZIP/CSV exports**.'
        ),
    },
    {
        'slug': 'objection-software-expensive',
        'title': 'Objection: "Your software is expensive"',
        'summary': 'ROI-backed value reframe across PrintFlow (₹49), EazeFlow (₹49), VidyaFlow (₹3,999/yr), and CardFlow.',
        'product_slug': 'corporate',
        'objection_text': 'Your software seems expensive for our budget.',
        'recommended_response': (
            'Let us break down cost per student or per batch rather than upfront totals:\n'
            '- **VidyaFlow Starter** is **₹3,999/year** — under **₹11 per day** or less than **₹10/student/year** for a 400-student school.\n'
            '- **PrintFlow** starts at **₹49** (`Silver`), saving hours of manual CorelDRAW card-by-card copy-pasting on a single print batch.\n'
            '- **CardFlow** has a one-time **₹4,999 setup fee** plus plans from **₹499** (`Starter`), paying for itself cleanly by eliminating manual photo-renaming errors and reprint waste.'
        ),
    },
    {
        'slug': 'objection-already-use-coreldraw',
        'title': 'Objection: "We already use CorelDRAW / manual templates"',
        'summary': 'Position PrintFlow as an accelerator alongside CorelDRAW rather than forcing designers to abandon CorelDRAW.',
        'product_slug': 'printflow',
        'objection_text': 'Our operators already design and print cards manually in CorelDRAW.',
        'recommended_response': (
            'You do **not** have to give up CorelDRAW! Keep using CorelDRAW to craft your creative master design, export that layout as an **editable PDF**, and let **PrintFlow** handle the repetitive data-merge grind: '
            'auto-mapping fields from CSV/CardFlow, linking student photos, generating dynamic QR/barcodes, and outputting print-ready **10-up / 25-up PVC sheets** with duplex alignment in minutes instead of hours.'
        ),
    },
    {
        'slug': 'objection-existing-school-erp',
        'title': 'Objection: "We already use another school ERP"',
        'summary': 'Compare VidyaFlow transparent annual pricing, QR Counter POS, and integrated Website bundle cleanly.',
        'product_slug': 'vidyaflow',
        'objection_text': 'We already have an existing school ERP system.',
        'recommended_response': (
            'Schools frequently switch to **VidyaFlow** because legacy ERPs charge hidden per-student fees, heavy setup retainers, or clunky outdated interfaces. '
            'VidyaFlow offers transparent annual pricing (**₹3,999 / ₹6,999 / ₹9,999 per year**), fast **Counter Fee POS with QR-verified receipts**, instant **SMS/WhatsApp absence alerts**, '
            'clean **CBSE grading**, and optional **School Website + VidyaFlow bundle** integration without per-student bloat.'
        ),
    },
    {
        'slug': 'objection-custom-pricing-discount',
        'title': 'Objection: "Can you give us a special discount or custom price?"',
        'summary': 'Protect rate integrity while offering legitimate multi-product bundles or milestone scoping.',
        'product_slug': 'corporate',
        'objection_text': 'Can we get a heavy discount on the listed price?',
        'recommended_response': (
            'Our standard software tiers (such as PrintFlow ₹49–₹99, EazeFlow ₹49–₹149, VidyaFlow ₹3,999–₹9,999/yr, and CardFlow ₹4,999 setup + plan) are already engineered with transparent Indian B2B pricing. '
            'Instead of ad-hoc discounting, we unlock extra value through **approved multi-product bundles** (such as **School Website + VidyaFlow + EazeFlow bundle eligibility**) or scope custom **Web Services** into phased milestones.'
        ),
    },
    {
        'slug': 'objection-custom-features',
        'title': 'Objection: "We need custom features / modifications"',
        'summary': 'Distinguish live core modules from scoped custom development milestones.',
        'product_slug': 'corporate',
        'objection_text': 'Will you customize features specifically for our workflow?',
        'recommended_response': (
            'Yes — KDR builds software directly with our engineering team. We first show you what is **already available out-of-the-box**, then capture any specialized custom requirement as a **separate scoped change request** '
            'with clear milestone quotation and timeline — without making unrealistic promises during initial sales.'
        ),
    },
    {
        'slug': 'objection-need-offline',
        'title': 'Objection: "We need completely offline software because internet is unstable"',
        'summary': 'Highlight EazeFlow Windows offline mode while explaining CardFlow/VidyaFlow multi-user cloud benefits honestly.',
        'product_slug': 'eazeflow',
        'objection_text': 'Our print shop or school wants software that works offline without internet.',
        'recommended_response': (
            '- For **photo/PDF utility studios**, **EazeFlow Pro (₹99)** and **EazeFlow Premium (₹149)** run a **Windows Desktop app**, with Premium delivering **100+ offline workstation tools**.\n'
            '- **CardFlow** and **VidyaFlow** require web connectivity because schools, field assistants, parents, and fee counters collaborate concurrently in real time, while PrintFlow & CardFlow allow exporting local print/CSV/ZIP packages for offline studio production.'
        ),
    },
    {
        'slug': 'objection-data-security',
        'title': 'Objection: "Is our student and school data safe?"',
        'summary': 'Explain RBAC, protected Nginx X-Accel-Redirect media, TLS encryption, audit trails, and DPDP readiness.',
        'product_slug': 'cardflow',
        'objection_text': 'How do we know our student photos and parent records will remain private and secure?',
        'recommended_response': (
            'KDR isolates institution data through **role-based access control** (organization-scoped managers, assistants, and operators), **HTTPS/TLS encryption**, **authenticated media delivery** (protected local storage served via authorized Nginx `X-Accel-Redirect` rather than open public folders), '
            'audit logs, and **DPDP compliance workflows** in CardFlow. Your customer records are never sold or shared across agencies.'
        ),
    },
    {
        'slug': 'objection-want-demo-first',
        'title': 'Objection: "Can we see a live demo before paying?"',
        'summary': 'Convert demo requests smoothly into guided product walkthroughs or sandbox testing.',
        'product_slug': 'corporate',
        'objection_text': 'We want to test or see a demo first before purchasing.',
        'recommended_response': (
            'Absolutely. We arrange a **15–20 minute live guided walkthrough** tailored to your institution or agency workflow (using your sample CSV/photo batch for CardFlow/PrintFlow or live Fee POS/Attendance flows for VidyaFlow). '
            'CardFlow also supports isolated evaluation sandboxes so your team can inspect real data workflows before onboarding.'
        ),
    },
    {
        'slug': 'objection-why-kdr-over-big-erp',
        'title': 'Objection: "Why choose KDR Softwares over big national ERP brands?"',
        'summary': 'Direct Indore engineering support, transparent pricing, and unified print + school + web ecosystem.',
        'product_slug': 'vidyaflow',
        'objection_text': 'Why should we pick KDR Softwares instead of a larger national school ERP vendor?',
        'recommended_response': (
            'Large national ERP vendors lock schools into steep per-student licensing, slow ticket queues, and zero support for print/utility workflows. '
            'With **KDR Softwares**, you get direct access to our engineering team in Indore, **predictable annual pricing** (₹3,999–₹9,999/yr for VidyaFlow), fast onboarding, '
            'and an integrated suite linking **School Website -> VidyaFlow ERP -> CardFlow & PrintFlow ID Cards -> EazeFlow Utilities** under one vendor.'
        ),
    },
    {
        'slug': 'objection-small-agency-setup-fee',
        'title': 'Objection: "We only handle 1–2 small schools; is CardFlow ₹4,999 setup worth it?"',
        'summary': 'Frame setup ROI and offer PrintFlow Silver (₹49) if they only need sheet imposition without multi-org collection.',
        'product_slug': 'cardflow',
        'objection_text': 'We only print for 1 or 2 small schools per season, why pay ₹4,999 setup for CardFlow?',
        'recommended_response': (
            'If you collect photos from field assistants or schools directly and spend days renaming/cropping portraits and handling reprints, CardFlow\'s **one-time ₹4,999 setup** covers base agency initialization and onboarding once — saving multiple days of labor every single season. '
            'Alternatively, if your school already hands you clean CSV + photos and you **only** need fast PDF field merge + **10-up/25-up PVC sheets**, start directly with **PrintFlow Silver (₹49)** with zero CardFlow setup fee!'
        ),
    },
]


PREDEFINED_QAS = [
    # ---------------- CARDFLOW (22 Q&As) ----------------
    {
        'product_slug': 'cardflow', 'intent': 'factual', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'What is CardFlow?',
        'alternative_phrasings': ['Explain CardFlow software', 'What does CardFlow do for ID card agencies?', 'CardFlow overview'],
        'synonyms': ['id card software', 'agency data portal', 'photo management'],
        'short_answer': 'CardFlow is KDR Softwares\' multi-organization ID card data collection, Biometric Photo QA, and production lifecycle platform for printing agencies and schools.',
        'detailed_answer': (
            'CardFlow organizes student and employee ID records across separate client organizations so agencies can collect clean data and portraits without WhatsApp or spreadsheet chaos.\n'
            '- **Key Capabilities:** Multi-institution workspaces, dynamic tables (`20 fields max` enforced in v2 backend; marketing copy lists `30 fields`), CSV/XLSX/DOCX import, **Biometric Photo QA Studio**, public student data collection links, and a **6-stage lifecycle** (`Pending -> Verified -> Approved -> Downloaded/Printed -> Pool -> Reprint`).\n'
            '- **Output:** Verified CSV/XLSX/DOCX/PDF records and organized ZIP portrait bundles compatible with **PrintFlow**.'
        ),
    },
    {
        'product_slug': 'cardflow', 'intent': 'pricing', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'What is the pricing and setup fee for CardFlow?',
        'alternative_phrasings': ['How much does CardFlow cost?', 'CardFlow price and plans', 'CardFlow ₹4999 setup fee details'],
        'synonyms': ['cost', 'charges', 'subscription', 'setup charge'],
        'short_answer': 'CardFlow charges a fixed ₹4,999 one-time setup fee plus Starter (₹499), Professional (₹749), or Business (₹999) plans.',
        'detailed_answer': (
            '- **One-Time Setup:** **₹4,999** fixed base license & multi-institution workstation initialization.\n'
            '- **Recurring Plans:** **Starter ₹499**, **Professional ₹749** (Most Popular), **Business ₹999**.\n'
            '*Exact plan limits and inclusions are rendered below directly from KDR\'s verified Pricing Registry (`KMPricingPlan`).*'
        ),
    },
    {
        'product_slug': 'cardflow', 'intent': 'feature', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'What are CardFlow roles, manager limits, and table field limits?',
        'alternative_phrasings': ['How many admins or assistants can CardFlow have?', 'CardFlow 20 fields vs 30 fields limit', 'CardFlow user hierarchy'],
        'synonyms': ['roles', 'admins', 'managers', 'assistants', 'quota', 'fields limit'],
        'short_answer': 'CardFlow supports agency managers, field assistants, operators, and photographers, with a documented conflict between v2 code limits (5 managers/org, 20 fields/table) and marketing copy (10 admins, 30 fields).',
        'detailed_answer': (
            '- **Verified Codebase Limits (`CARDFLOW_DEPLOYMENT_CONTEXT.md`):** Up to **5 managers per organization** (`1 Prime Manager + 4 Super Managers`), **100 Assistants per manager**, and **20 custom fields max per table**, across a 9-role RBAC hierarchy (`prime_admin`, `prime_operator`, `super_admin`, `operator`, `prime_manager`, `super_manager`, `assistant`, `photographer`, `manager`).\n'
            '- **Marketing / Legacy KM Spec:** States up to **10 Admins/org**, **30 fields/table**, and **5,000 rows/table**.\n'
            '> **Source Conflict Disclosed:** Our Conflict Registry flags this mismatch (`20 vs 30 fields`, `5 managers vs 10 admins`) for admin alignment; quote **20 fields / 5 managers** conservatively unless Engineering approves an override.'
        ),
    },
    {
        'product_slug': 'cardflow', 'intent': 'feature', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'What import and export formats does CardFlow support?',
        'alternative_phrasings': ['CardFlow import export options', 'Can CardFlow import Excel CSV and DOCX?', 'How does CardFlow export for PrintFlow?'],
        'synonyms': ['csv', 'xlsx', 'docx', 'zip', 'pdf'],
        'short_answer': 'CardFlow imports CSV, XLSX, DOCX (including embedded photos), and ZIP photo folders, and exports verified CSV/XLSX/DOCX/PDF plus PrintFlow-ready photo archives.',
        'detailed_answer': (
            '- **Imports:** Excel `.xlsx`, `.csv`, Word `.docx` (extracting embedded images), and bulk photo `.zip` folders mapped by admission/roll identifier.\n'
            '- **Exports:** Structured CSV/XLSX tables, DOCX/PDF sheets, and PrintFlow-compatible ZIP portrait archives.'
        ),
    },
    {
        'product_slug': 'cardflow', 'intent': 'feature', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'How does the CardFlow 6-stage lifecycle and reprint workflow work?',
        'alternative_phrasings': ['CardFlow stages Pending Verified Approved', 'How do reprints work in CardFlow?'],
        'synonyms': ['workflow', 'reprint', 'pool', 'status stages'],
        'short_answer': 'Every card batch progresses through 6 tracked stages: Pending -> Verified -> Approved -> Downloaded/Printed -> Pool -> Reprint.',
        'detailed_answer': (
            '1. **Pending:** Newly imported or submitted via field assistants / public collection links.\n'
            '2. **Verified:** Cleaned via Biometric Photo QA & manager check.\n'
            '3. **Approved:** Locked and cleared for production.\n'
            '4. **Downloaded / Printed:** Exported into print batches.\n'
            '5. **Pool:** Completed records archived cleanly for lookup.\n'
            '6. **Reprint:** Single/group correction requests tracked with in-place versioning and audit logs.'
        ),
    },
    {
        'product_slug': 'cardflow', 'intent': 'feature', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'What is Biometric Photo QA Studio in CardFlow?',
        'alternative_phrasings': ['How does CardFlow crop and validate student photos?', 'CardFlow photo QA features'],
        'synonyms': ['photo crop', 'portrait verification', 'aspect ratio', 'face'],
        'short_answer': 'Biometric Photo QA Studio validates uploaded portraits, enforces framing/crop consistency, and detects missing or corrupted student images before printing.',
        'detailed_answer': 'Operators can review queued student/staff portraits, enforce consistent aspect ratios and thumbnails via `CardMedia`, reject blurry/wrong uploads cleanly, and avoid costly PVC misprints.'
    },
    {
        'product_slug': 'cardflow', 'intent': 'feature', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'Does CardFlow use Azure Blob Storage or cloud S3 for photos?',
        'alternative_phrasings': ['Where are CardFlow photos stored?', 'CardFlow storage architecture'],
        'synonyms': ['storage', 'media_root', 'x-accel-redirect', 'azure', 's3'],
        'short_answer': 'No — CardFlow v2 does NOT use Azure Blob Storage; verified production code stores media on local server disk served securely via Nginx X-Accel-Redirect.',
        'detailed_answer': 'All active portraits are managed through `CardMedia` under `MEDIA_ROOT` at `card_media/{client_id}/{media_type}/...` and delivered only to authenticated sessions via Nginx `X-Accel-Redirect`. Legacy `IDCard.photo` is deprecated.'
    },
    {
        'product_slug': 'cardflow', 'intent': 'factual', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'Is CardFlow load-tested for 200,000 cards or 140 concurrent assistants?',
        'alternative_phrasings': ['What are CardFlow load test benchmarks?', 'CardFlow concurrency benchmark results'],
        'synonyms': ['benchmark', 'load test', '200k', '140 assistants'],
        'short_answer': 'No executed benchmark metrics exist yet — the CardFlow .benchmarks/ directory is empty, and 200k cards / 140 concurrent assistants represent unexecuted planning scenarios.',
        'detailed_answer': 'Per `CARDFLOW_DEPLOYMENT_CONTEXT.md`, treat 200,000-card and 140-assistant figures strictly as unverified architectural scenarios until formal stress tests are executed and recorded.'
    },
    {
        'product_slug': 'cardflow', 'intent': 'feature', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'How do public collection portals and field assistants work in CardFlow?',
        'alternative_phrasings': ['Can students or parents upload their own ID card photo in CardFlow?', 'CardFlow collection campaign'],
        'synonyms': ['collection link', 'assistant', 'self registration'],
        'short_answer': 'Managers can generate campaign links (`web_app/`) for direct demographic & photo collection or assign scoped field Assistants (up to 100 per manager) to collect data on campus.',
        'detailed_answer': 'Collected records land cleanly in `Pending` status inside the specific institution workspace, keeping agency admins in complete approval control.'
    },
    {
        'product_slug': 'cardflow', 'intent': 'sales', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'How should sales pitch CardFlow to an ID card printing agency?',
        'alternative_phrasings': ['CardFlow sales pitch', 'Who is the ideal customer for CardFlow?'],
        'synonyms': ['pitch', 'demo', 'agency'],
        'short_answer': 'Lead with eliminating WhatsApp/Excel photo chaos across multiple schools: multi-org separation, assistant delegation, Biometric Photo QA, and PrintFlow-ready exports.',
        'detailed_answer': 'Ask how many hours their studio wastes matching student names to mismatched photos during March–July school season. Show CardFlow Starter ₹499 / Pro ₹749 / Business ₹999 + one-time ₹4,999 setup.'
    },
    {
        'product_slug': 'cardflow', 'intent': 'objection', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'How to counter "CardFlow is just Excel / Google Sheets, why pay?"',
        'alternative_phrasings': ['Why use CardFlow instead of Excel?', 'Customer says Excel is enough for ID cards'],
        'synonyms': ['excel', 'spreadsheet', 'google sheets'],
        'short_answer': 'Excel cannot run Biometric Photo QA, scoped field-assistant quotas, public school collection portals, 6-stage reprint tracking, or PrintFlow ZIP exports.',
        'detailed_answer': 'Spreadsheets break as soon as 500–2,000 student photos arrive via WhatsApp with duplicate roll numbers. CardFlow pairs tabular entry with structured `CardMedia` photo validation, role isolation, and verified print-batch exports.'
    },
    {
        'product_slug': 'cardflow', 'intent': 'comparison', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'What is the difference between CardFlow and PrintFlow?',
        'alternative_phrasings': ['Compare CardFlow vs PrintFlow', 'Do I need both CardFlow and PrintFlow?'],
        'synonyms': ['vs', 'compare', 'difference', 'together'],
        'short_answer': 'CardFlow manages multi-school ID data collection, photo QA, and approvals; PrintFlow takes editable PDF templates and generates barcodes plus 10-up/25-up PVC print sheets.',
        'detailed_answer': (
            '| Stage | Product | Purpose |\n|---|---|---|\n'
            '| **Stage 1 (Data & QA)** | **CardFlow** | Collect school records, validate portraits, track 6-stage approvals & reprints |\n'
            '| **Stage 2 (Print Sheet)** | **PrintFlow** | Auto-fill editable PDF templates from CSV/CardFlow + output QR/Barcodes & 10-up/25-up sheets |\n\n'
            'Agencies use them sequentially: export verified ZIP+CSV from CardFlow -> batch print sheets in PrintFlow.'
        ),
    },
    {
        'product_slug': 'cardflow', 'intent': 'troubleshooting', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'How to troubleshoot missing or unmatched student photos in CardFlow imports?',
        'alternative_phrasings': ['Photos not linking in CardFlow CSV upload', 'CardFlow photo match issue'],
        'synonyms': ['photo mismatch', 'zip import', 'broken image'],
        'short_answer': 'Ensure the photo filename column in CSV/XLSX matches the image filename inside the uploaded ZIP folder cleanly without extra spaces or unsupported extensions.',
        'detailed_answer': '1. Confirm image files are valid JPG/PNG.\n2. Check that the table schema contains a dedicated photo column.\n3. Re-upload via Biometric Photo QA Studio or match helper and inspect `Pending` validation logs.'
    },
    {
        'product_slug': 'cardflow', 'intent': 'factual', 'language': 'hi_en', 'fact_status': 'available',
        'canonical_question': 'CardFlow kya hai aur ID card agencies ke liye kaise kaam karta hai?',
        'alternative_phrasings': ['CardFlow kaise use karte hain?', 'CardFlow ke features hindi me batao'],
        'synonyms': ['kya hai', 'kaise kaam', 'hinglish'],
        'short_answer': 'CardFlow ID card printing agencies ke liye multi-school data collection, photo verification (Biometric QA), assistant delegation aur PrintFlow export software hai.',
        'detailed_answer': (
            '- Har school ya client ke liye alag **Organization Workspace** banta hai.\n'
            '- Aap CSV/Excel, DOCX, public collection link ya field assistants ke through data aur photos collect kar sakte hain.\n'
            '- **6-Stage Lifecycle** (`Pending -> Verified -> Approved -> Downloaded/Printed -> Pool -> Reprint`) se har batch track hota hai.\n'
            '- **Limits Notice:** V2 backend code me **20 fields/table** aur **5 managers/org** enforced hain (marketing copy me 30 fields / 10 admins likha hai — conflict registry me flagged hai).'
        ),
    },
    {
        'product_slug': 'cardflow', 'intent': 'pricing', 'language': 'hi_en', 'fact_status': 'available',
        'canonical_question': 'CardFlow ka price aur one-time setup charge kitna hai?',
        'alternative_phrasings': ['CardFlow kitne ka hai?', 'CardFlow me setup fee kitni lagti hai?'],
        'synonyms': ['kitne ka', 'kharch', 'rate', 'setup charge'],
        'short_answer': 'CardFlow me ₹4,999 one-time setup fee hai aur recurring plans ₹499 (Starter), ₹749 (Pro), ₹999 (Business) se start hote hain.',
        'detailed_answer': 'One-time ₹4,999 agency setup ke saath multi-school database initialization aur onboarding milta hai. Neeche live `KMPricingPlan` table dekhein.'
    },
    {
        'product_slug': 'cardflow', 'intent': 'feature', 'language': 'hi_en', 'fact_status': 'available',
        'canonical_question': 'CardFlow me kitne assistant, admin aur table fields add kar sakte hain?',
        'alternative_phrasings': ['CardFlow limit kitni hai?', 'Kitne manager aur assistant bante hain CardFlow me?'],
        'synonyms': ['kitne', 'limit', 'assistant', 'fields'],
        'short_answer': 'Verified CardFlow v2 codebase ke hisab se ek org me max 5 managers (1 Prime + 4 Super), har manager ke niche 100 assistants, aur table me max 20 fields hote hain (marketing doc me 10 admins / 30 fields mentioned hai — conflict flagged).',
        'detailed_answer': 'Sales ya onboarding ke waqt conservative code limits (**5 managers/org**, **100 assistants/manager**, **20 fields/table**) hi quote karein.'
    },
    {
        'product_slug': 'cardflow', 'intent': 'objection', 'language': 'hi_en', 'fact_status': 'available',
        'canonical_question': 'Customer bole ki Excel free hai toh CardFlow kyun kharidein?',
        'alternative_phrasings': ['Excel ke mukable CardFlow ka kya fayda hai?', 'Why CardFlow over Excel in Hinglish'],
        'synonyms': ['excel free', 'kyun lein'],
        'short_answer': 'Excel me sirf text rows aati hain — student photos ka automatic matching, Biometric crop QA, field assistant limits, public collection portal aur reprint tracking sirf CardFlow me milta hai.',
        'detailed_answer': 'School season me WhatsApp se aayi photos aur galat roll numbers match karne me print shops ke din kharab hote hain; CardFlow yeh poora workflow clean banata hai aur direct PrintFlow export deta hai.'
    },
    {
        'product_slug': 'cardflow', 'intent': 'feature', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'Does CardFlow support desktop and mobile apps?',
        'alternative_phrasings': ['CardFlow Android app and desktop utility', 'How does CardFlow mobile API work?'],
        'synonyms': ['android', 'desktop', 'mobile', 'saas'],
        'short_answer': 'CardFlow v2 runs primarily as a React + Django ASGI Web SaaS platform with dedicated backend APIs for companion tools (`desktop_app/`, `mobile_api/`, and public `web_app/`).',
        'detailed_answer': 'Note that marketing tiers highlight Desktop + Android companion workflows (`Pro`/`Business`), while the core repository operates as a browser SaaS paired with companion endpoints.'
    },
    {
        'product_slug': 'cardflow', 'intent': 'feature', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'Does CardFlow support DPDP compliance and guest demo sandboxes?',
        'alternative_phrasings': ['CardFlow privacy compliance', 'Can prospects test CardFlow in a sandbox?'],
        'synonyms': ['dpdp', 'sandbox', 'privacy', 'trial'],
        'short_answer': 'Yes, the verified CardFlow v2 codebase includes `dpdp` compliance endpoints and isolated `guest_sandboxes` for evaluation.',
        'detailed_answer': 'Client organizations get strict tenant isolation so prospect evaluations never touch live agency production tables.'
    },
    {
        'product_slug': 'cardflow', 'intent': 'support', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'When should a CardFlow request be escalated to Engineering or Product Management?',
        'alternative_phrasings': ['CardFlow escalation rules', 'Increasing 20-field limit in CardFlow'],
        'synonyms': ['escalate', 'limit override', 'bug'],
        'short_answer': 'Escalate any request requiring >20 fields/table, >5 managers/org, custom DB migrations, or unverified load-test guarantees (>200k records).',
        'detailed_answer': 'Do not promise limit overrides verbally without Engineering sign-off.'
    },

    # ---------------- VIDYAFLOW (15 Q&As) ----------------
    {
        'product_slug': 'vidyaflow', 'intent': 'factual', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'What is VidyaFlow?',
        'alternative_phrasings': ['Explain VidyaFlow school ERP', 'VidyaFlow overview'],
        'synonyms': ['school erp', 'campus software', 'vidya flow'],
        'short_answer': 'VidyaFlow is KDR Softwares\' school management platform built for Indian schools, featuring released Student Information System (SIS), Attendance Alerts, Fee Counter POS with QR receipts, and CBSE Grading.',
        'detailed_answer': 'VidyaFlow streamlines admissions, daily attendance notifications to parents via SMS/WhatsApp, multi-head fee collection, and CBSE report cards on transparent annual pricing starting at ₹3,999/year.'
    },
    {
        'product_slug': 'vidyaflow', 'intent': 'pricing', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'What are the VidyaFlow pricing plans and annual rates?',
        'alternative_phrasings': ['Compare VidyaFlow plans', 'VidyaFlow Starter Pro Enterprise price', 'How much does VidyaFlow cost per year?'],
        'synonyms': ['fees', 'cost', 'annual', 'starter', 'pro', 'enterprise'],
        'short_answer': 'VidyaFlow has 3 verified annual plans: Starter (₹3,999/yr), Pro (₹6,999/yr), and Enterprise (₹9,999/yr).',
        'detailed_answer': 'All plans follow annual institutional billing with zero hidden per-student bloat. Historical monthly pricing is archived and superseded — quote only current annual plans below.'
    },
    {
        'product_slug': 'vidyaflow', 'intent': 'feature', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'What modules are currently released vs planned in VidyaFlow?',
        'alternative_phrasings': ['Which VidyaFlow features are live today?', 'Is AI Teacher Assistant or RFID attendance live in VidyaFlow?', 'VidyaFlow 30 modules status'],
        'synonyms': ['implemented', 'roadmap', 'rfid', 'ai teacher', 'live modules'],
        'short_answer': 'Released Today: SIS, Attendance + SMS/WhatsApp alerts, Fee Counter POS with QR receipts, and CBSE Examination Engine. Planned Roadmap: AI Teacher Assistant, RFID gate attendance, and phased extended ERP modules.',
        'detailed_answer': (
            '- **Confirmed Live / Released:**\n'
            '  1. Student Information System (SIS & document vault)\n'
            '  2. Daily Attendance & automated SMS/WhatsApp absence alerts\n'
            '  3. Multi-head Fee Management & Counter POS with QR verification\n'
            '  4. CBSE Examination & Grading Engine\n'
            '- **Planned / Under Development (Do NOT sell as currently live):**\n'
            '  - AI Teacher Assistant (lesson plan generator)\n'
            '  - RFID automated gate attendance\n'
            '  - Full 30-module / 180+ submodule extended suite (phased rollout).'
        ),
    },
    {
        'product_slug': 'vidyaflow', 'intent': 'feature', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'How does Fee Management and QR Receipt POS work in VidyaFlow?',
        'alternative_phrasings': ['VidyaFlow fee collection receipts', 'QR code fee receipt in VidyaFlow'],
        'synonyms': ['fee pos', 'tuition fee', 'receipt', 'qr'],
        'short_answer': 'VidyaFlow supports multi-head fee scheduling (Tuition, Transport, Lab, Annual) and generates instant counter receipts embedded with verifiable QR codes.',
        'detailed_answer': 'School accountants can reconcile daily counter receipts instantly and prevent fake or altered duplicate receipts via QR verification.'
    },
    {
        'product_slug': 'vidyaflow', 'intent': 'feature', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'Does VidyaFlow support CBSE examination grading and report cards?',
        'alternative_phrasings': ['VidyaFlow marksheet generation', 'CBSE exam module in VidyaFlow'],
        'synonyms': ['cbse', 'exam', 'grading', 'report card', 'marksheet'],
        'short_answer': 'Yes, VidyaFlow includes an implemented CBSE Examination & Grading Engine covering periodic assessments, half-yearly, and annual mark sheets.',
        'detailed_answer': 'Grades and co-scholastic calculations align with CBSE grading tables for clean printable report cards.'
    },
    {
        'product_slug': 'vidyaflow', 'intent': 'feature', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'How does VidyaFlow send attendance alerts to parents?',
        'alternative_phrasings': ['Parent absence SMS WhatsApp alerts in VidyaFlow', 'VidyaFlow attendance notification'],
        'synonyms': ['sms', 'whatsapp', 'absent', 'parent alert'],
        'short_answer': 'When teachers mark daily attendance, VidyaFlow automatically triggers instant SMS or WhatsApp absence notifications to registered parent contacts.',
        'detailed_answer': 'Requires school-configured SMS/WhatsApp messaging gateway credentials; parent alerts significantly reduce truancy and office inquiry calls.'
    },
    {
        'product_slug': 'vidyaflow', 'intent': 'comparison', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'How does the School Website + VidyaFlow bundle work?',
        'alternative_phrasings': ['Can a school use Web Services, VidyaFlow, and EazeFlow together?', 'School digital bundle details'],
        'synonyms': ['bundle', 'website', 'combo', 'all products'],
        'short_answer': 'Schools get a unified stack: KDR Web Services builds their public CBSE/admission website, VidyaFlow powers internal ERP/Fees/Exams, CardFlow+PrintFlow handles ID cards, and EazeFlow handles office photo/PDF utilities.',
        'detailed_answer': 'Public enquiries from the school website flow smoothly into admissions tracking while eliminating multi-vendor headaches.'
    },
    {
        'product_slug': 'vidyaflow', 'intent': 'sales', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'How to pitch VidyaFlow to school principals and directors?',
        'alternative_phrasings': ['VidyaFlow sales pitch', 'Selling VidyaFlow to Madhya Pradesh schools'],
        'synonyms': ['principal', 'trustee', 'pitch', 'demo'],
        'short_answer': 'Focus on zero per-student fee bloat (₹3,999–₹9,999/yr fixed annual tiers), instant QR Fee POS receipts stopping cash leakage, parent absence alerts, and CBSE marksheets.',
        'detailed_answer': 'Keep promises anchored strictly to the 4 released core modules while offering phased roadmap visibility honestly.'
    },
    {
        'product_slug': 'vidyaflow', 'intent': 'objection', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'How to respond when a school says they already use another ERP?',
        'alternative_phrasings': ['Counter objection: We already have a school ERP', 'VidyaFlow vs big ERP competitors'],
        'synonyms': ['competitor', 'already using erp', 'switch'],
        'short_answer': 'Highlight VidyaFlow\'s transparent fixed annual plans (no surprise per-student fees), counter QR receipt accuracy, local Indore support, and optional website bundle.',
        'detailed_answer': 'Ask if their current ERP charges extra per student or delays support tickets during exam/admission rush, then schedule a 15-minute side-by-side demo.'
    },
    {
        'product_slug': 'vidyaflow', 'intent': 'pricing', 'language': 'hi_en', 'fact_status': 'available',
        'canonical_question': 'VidyaFlow school software ka annual price kya hai?',
        'alternative_phrasings': ['VidyaFlow kitne rupaye saal ka padta hai?', 'VidyaFlow plans Hindi me'],
        'synonyms': ['saal ka price', 'school software cost'],
        'short_answer': 'VidyaFlow ke 3 annual plans hain: Starter ₹3,999/year, Pro ₹6,999/year, aur Enterprise ₹9,999/year.',
        'detailed_answer': 'Isme per-student hidden fees nahi hoti. School Website + VidyaFlow bundle ke liye custom milestone quote ke saath onboarding ho sakti hai.'
    },
    {
        'product_slug': 'vidyaflow', 'intent': 'feature', 'language': 'hi_en', 'fact_status': 'available',
        'canonical_question': 'VidyaFlow me kaunse modules abhi live hain aur kaunse upcoming hain?',
        'alternative_phrasings': ['Kya VidyaFlow me RFID aur AI teacher abhi milta hai?', 'VidyaFlow released vs planned Hinglish'],
        'synonyms': ['abhi live', 'upcoming', 'rfid', 'ai teacher'],
        'short_answer': 'Abhi Live: SIS, Attendance + SMS/WhatsApp alerts, Fee POS QR receipt aur CBSE Exam/Grading. Upcoming/Planned: AI Teacher Assistant aur RFID gate attendance.',
        'detailed_answer': 'Customer ko hamesha clear batayein ki AI Teacher Assistant aur RFID hardware integration abhi Roadmap me hain, live released nahi hain.'
    },
    {
        'product_slug': 'vidyaflow', 'intent': 'troubleshooting', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'What to check if VidyaFlow SMS/WhatsApp absence alerts are not firing?',
        'alternative_phrasings': ['VidyaFlow parent alerts failing', 'Attendance SMS not delivered'],
        'synonyms': ['sms error', 'whatsapp alert', 'delivery fail'],
        'short_answer': 'Verify approved DLT/messaging templates, active gateway balance/API key, guardian mobile format (10 digits), and confirm the student was marked Absent & Saved.',
        'detailed_answer': 'If gateway credentials return HTTP 401/403 or template IDs mismatch, escalate logs to Support Engineering.'
    },
    {
        'product_slug': 'vidyaflow', 'intent': 'factual', 'language': 'en', 'fact_status': 'historical',
        'canonical_question': 'What was VidyaFlow historical pricing?',
        'alternative_phrasings': ['Old VidyaFlow price', 'Legacy ₹499 VidyaFlow plan'],
        'synonyms': ['historical', 'old price', 'legacy'],
        'short_answer': 'Historical / archived VidyaFlow monthly pricing (₹499/mo) is superseded and must NEVER be quoted for new sales — current plans are ₹3,999 / ₹6,999 / ₹9,999 annually.',
        'detailed_answer': 'Always quote current `KMPricingPlan` annual tiers for any active inquiry.'
    },
    {
        'product_slug': 'vidyaflow', 'intent': 'feature', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'Can VidyaFlow integrate with CardFlow for annual school ID cards?',
        'alternative_phrasings': ['VidyaFlow student data to CardFlow', 'ID cards for VidyaFlow schools'],
        'synonyms': ['export student', 'id card integration'],
        'short_answer': 'Yes, student admission records and photos from VidyaFlow SIS can be exported cleanly into CSV/XLSX workflows for CardFlow and PrintFlow ID production.',
        'detailed_answer': 'This keeps school admissions synced seamlessly with seasonal ID printing.'
    },
    {
        'product_slug': 'vidyaflow', 'intent': 'sales', 'language': 'hi_en', 'fact_status': 'available',
        'canonical_question': 'School bole ki hamare paas pehle se ERP hai toh VidyaFlow kaise pitch karein?',
        'alternative_phrasings': ['School already has ERP Hinglish counter'],
        'synonyms': ['pehle se erp', 'switch'],
        'short_answer': 'Unhein batayein ki VidyaFlow me zero per-student hidden fees hai (₹3,999/yr fixed start), counter QR receipt se cash leakage rukta hai, aur Indore se direct support milta hai.',
        'detailed_answer': 'Exam report card aur fee counter ke 15-minute live demo ke liye invite karein.'
    },

    # ---------------- PRINTFLOW (10 Q&As) ----------------
    {
        'product_slug': 'printflow', 'intent': 'factual', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'What is PrintFlow and how does editable PDF field mapping work?',
        'alternative_phrasings': ['How does PrintFlow work with editable PDF templates?', 'Explain PrintFlow software'],
        'synonyms': ['imposition', 'pdf mapping', 'pvc sheet', '10 up', '25 up'],
        'short_answer': 'PrintFlow automates ID card population by detecting editable PDF template fields, binding CSV or CardFlow data + photos, adding QR/Barcodes, and outputting single proofs or 10-up / 25-up PVC sheets.',
        'detailed_answer': 'Operators export their master design as an **editable PDF** (not a flattened JPEG scan), map detected placeholders to data columns once, and generate hundreds of print-ready pages automatically.'
    },
    {
        'product_slug': 'printflow', 'intent': 'pricing', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'What are PrintFlow plans and pricing?',
        'alternative_phrasings': ['Compare PrintFlow Silver Gold Platinum plans', 'PrintFlow price'],
        'synonyms': ['silver', 'gold', 'platinum', 'cost'],
        'short_answer': 'PrintFlow offers three ultra-accessible plans: Silver (₹49), Gold (₹69), and Platinum (₹99).',
        'detailed_answer': 'Silver covers single-operator quick jobs, Gold unlocks advanced batch imposition & barcodes, and Platinum supports multi-operator commercial studios.'
    },
    {
        'product_slug': 'printflow', 'intent': 'feature', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'Can PrintFlow auto-detect fields on scanned JPG/PNG or flattened PDF images?',
        'alternative_phrasings': ['Why is PrintFlow not detecting fields in my PDF?', 'PrintFlow editable PDF limitation'],
        'synonyms': ['scanned pdf', 'jpg', 'flattened', 'curves'],
        'short_answer': 'No — PrintFlow requires an editable PDF master with selectable text placeholders or AcroForm fields. Flattened raster scans or converted-to-curves PDFs cannot auto-detect fields.',
        'detailed_answer': 'Ensure CorelDRAW / Illustrator exports preserve selectable text boxes or form placeholders before uploading the template into PrintFlow.'
    },
    {
        'product_slug': 'printflow', 'intent': 'feature', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'Does PrintFlow support 10-up and 25-up PVC sheets with duplex printing and barcodes?',
        'alternative_phrasings': ['PrintFlow sheet imposition layouts', 'QR code and barcode generation in PrintFlow'],
        'synonyms': ['10-up', '25-up', 'duplex', 'barcode', 'qr code'],
        'short_answer': 'Yes, PrintFlow generates single customer proofs as well as 10-up PVC and 25-up sheet impositions with duplex alignment and dynamic QR/Barcode generation.',
        'detailed_answer': 'Print operators can verify alignment on a 1-card proof before committing bulk PVC sheets.'
    },
    {
        'product_slug': 'printflow', 'intent': 'objection', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'How to counter "We already design and print cards manually in CorelDRAW"?',
        'alternative_phrasings': ['PrintFlow vs manual CorelDRAW print merge', 'Why PrintFlow if we have CorelDRAW?'],
        'synonyms': ['coreldraw', 'manual', 'print merge'],
        'short_answer': 'Keep CorelDRAW for design! Export your design as an editable PDF and use PrintFlow to eliminate slow manual merge errors, barcode generation headaches, and 10-up/25-up layout alignment.',
        'detailed_answer': 'Operators finish a 500-card school batch in minutes rather than spending half a night duplicating pages manually.'
    },
    {
        'product_slug': 'printflow', 'intent': 'comparison', 'language': 'hi_en', 'fact_status': 'available',
        'canonical_question': 'PrintFlow aur CardFlow me kya farq hai?',
        'alternative_phrasings': ['CardFlow vs PrintFlow Hinglish', 'PrintFlow se PVC card sheet kaise print hoti hai?'],
        'synonyms': ['farq', 'pvc sheet', 'print kaise'],
        'short_answer': 'CardFlow schools aur assistants se photo + data collect karke verify karta hai, jabki PrintFlow editable PDF master design me CSV/CardFlow data bhar kar QR/Barcode aur 10-up/25-up PVC sheet print-ready banata hai.',
        'detailed_answer': 'Chhote batch ke liye direct PrintFlow Silver (₹49) use ho sakta hai; bade school orders ke liye CardFlow + PrintFlow best combo hai.'
    },
    {
        'product_slug': 'printflow', 'intent': 'troubleshooting', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'How to fix misaligned front-and-back (duplex) cards in PrintFlow sheets?',
        'alternative_phrasings': ['PrintFlow back side not matching front', 'Duplex offset alignment'],
        'synonyms': ['duplex', 'alignment', 'back side', 'mirror'],
        'short_answer': 'Inspect page size/bleed symmetry on both editable PDF sides, calibrate printer duplex margin offset, and verify with a 1-sheet paper proof before printing PVC.',
        'detailed_answer': 'Also check whether row order reversal (mirroring columns left-to-right for duplex flip) is enabled for your sheet grid.'
    },
    {
        'product_slug': 'printflow', 'intent': 'feature', 'language': 'hi_en', 'fact_status': 'available',
        'canonical_question': 'Kya PrintFlow scanned JPG ya flat image PDF par auto-fill karta hai?',
        'alternative_phrasings': ['Image template par PrintFlow chalega kya?'],
        'synonyms': ['scanned', 'jpg', 'flat pdf'],
        'short_answer': 'Nahi, auto-mapping ke liye master design **editable PDF** (selectable text placeholders / AcroForm fields) hona zaroori hai — flat JPG/scanned raster image seedha auto-map nahi hoti.',
        'detailed_answer': 'CorelDRAW ya PDF editor se editable text placeholders rakh kar PDF export karein.'
    },
    {
        'product_slug': 'printflow', 'intent': 'sales', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'Who should buy PrintFlow Platinum (₹99) vs Silver (₹49)?',
        'alternative_phrasings': ['PrintFlow tier recommendation', 'Difference between PrintFlow Gold and Platinum'],
        'synonyms': ['platinum', 'silver', 'gold', 'which plan'],
        'short_answer': 'Choose Silver (₹49) for single operators testing quick layouts, Gold (₹69) for high-volume barcode & batch imposition, and Platinum (₹99) for multi-operator print studios.',
        'detailed_answer': 'See live tier specs in the pricing table below.'
    },
    {
        'product_slug': 'printflow', 'intent': 'factual', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'Can PrintFlow work without CardFlow?',
        'alternative_phrasings': ['Do I have to buy CardFlow to use PrintFlow?', 'Standalone PrintFlow usage'],
        'synonyms': ['standalone', 'csv only', 'without cardflow'],
        'short_answer': 'Yes! PrintFlow works standalone with any clean CSV + portrait folder — CardFlow is only needed if you also want multi-school data collection, assistant quotas, and QA staging.',
        'detailed_answer': 'This makes PrintFlow Silver (₹49) the fastest entry point for operators who already receive clean data.'
    },

    # ---------------- EAZEFLOW (10 Q&As) ----------------
    {
        'product_slug': 'eazeflow', 'intent': 'factual', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'What is EazeFlow and who uses it?',
        'alternative_phrasings': ['Explain EazeFlow utility software', 'What tools are inside EazeFlow?'],
        'synonyms': ['utility', 'passport photo', 'compressor', 'pdf tools'],
        'short_answer': 'EazeFlow is KDR\'s high-speed document, image compression (exact KB targeting), Passport Photo Studio, and PDF utility suite built for CSC centers, photo studios, schools, and offices.',
        'detailed_answer': 'Available on browser (`Starter` 30 tools, `Pro` 75 tools Web+Windows, `Premium` 100+ tools with Offline Windows workstation).'
    },
    {
        'product_slug': 'eazeflow', 'intent': 'pricing', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'What are EazeFlow plans and pricing?',
        'alternative_phrasings': ['Compare EazeFlow Starter Pro Premium', 'EazeFlow price', 'What features are included in EazeFlow Premium?'],
        'synonyms': ['49', '99', '149', 'premium', 'plans'],
        'short_answer': 'EazeFlow has 3 verified tiers: Starter (₹49, 30 web tools), Pro (₹99, 75 tools Web+Windows), and Premium (₹149, 100+ tools with Offline Windows mode).',
        'detailed_answer': 'Promotional/first-year waivers apply strictly under verified bundle eligibility (never promise blanket unconditional lifetime free access for Premium).'
    },
    {
        'product_slug': 'eazeflow', 'intent': 'feature', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'Which EazeFlow plans work offline on Windows?',
        'alternative_phrasings': ['Does EazeFlow work offline without internet?', 'EazeFlow Windows desktop app'],
        'synonyms': ['offline', 'windows', 'desktop', 'no internet'],
        'short_answer': 'EazeFlow Pro (₹99) adds the Windows Desktop app, and EazeFlow Premium (₹149) unlocks full 100+ tool offline workstation processing without requiring active internet.',
        'detailed_answer': 'Ideal for rural CSC centers, exam kiosks, and high-privacy document counters.'
    },
    {
        'product_slug': 'eazeflow', 'intent': 'feature', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'What is the free first-year EazeFlow offer and who is eligible?',
        'alternative_phrasings': ['Is EazeFlow free for 1 year?', 'Free EazeFlow bundle eligibility'],
        'synonyms': ['free offer', '1 year free', 'promo', 'eligibility'],
        'short_answer': 'First-year promotional EazeFlow waivers apply only to eligible KDR bundle onboarding (such as School Website + VidyaFlow bundles or active promo campaigns), not as unconditional permanent free Premium access.',
        'detailed_answer': 'Confirm active campaign eligibility on the account before confirming zero-fee provisioning.'
    },
    {
        'product_slug': 'eazeflow', 'intent': 'feature', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'How does EazeFlow exact-KB image compression and Passport Photo Studio work?',
        'alternative_phrasings': ['Compress photo to exact 20KB or 50KB in EazeFlow', 'EazeFlow government portal photo prep'],
        'synonyms': ['20kb', '50kb', 'passport', 'quantization'],
        'short_answer': 'Operators enter exact target file sizes (e.g., 20 KB or 50 KB for exam/CSC portals) and generate clean print-ready passport photo sheets with automatic sizing and quantization.',
        'detailed_answer': 'Removes guesswork vs generic online websites and keeps sensitive citizen documents local in Premium offline mode.'
    },
    {
        'product_slug': 'eazeflow', 'intent': 'feature', 'language': 'hi_en', 'fact_status': 'available',
        'canonical_question': 'Kya EazeFlow bina internet ke offline Windows par chalta hai?',
        'alternative_phrasings': ['EazeFlow offline Windows mode', 'CSC center ke liye EazeFlow'],
        'synonyms': ['bina internet', 'offline', 'windows'],
        'short_answer': 'Haan, EazeFlow Pro (₹99) me Windows app milta hai aur EazeFlow Premium (₹149) me 100+ utility tools poori tarah offline Windows par kaam karte hain.',
        'detailed_answer': 'Starter (₹49) sirf web browser par 30 tools ke liye hai.'
    },
    {
        'product_slug': 'eazeflow', 'intent': 'feature', 'language': 'hi_en', 'fact_status': 'available',
        'canonical_question': 'EazeFlow 1-year free offer kis condition par milta hai?',
        'alternative_phrasings': ['EazeFlow free kaise milta hai?', 'Free year offer eligibility Hinglish'],
        'synonyms': ['free offer', 'condition', 'bundle'],
        'short_answer': 'First-year promotional access qualifying KDR bundles (jaise School Website + VidyaFlow ya active onboarding promos) ke saath milta hai — har standalone buyer ko lifetime free Premium nahi milta.',
        'detailed_answer': 'Exact bundle confirmation ke baad hi offer apply hota hai.'
    },
    {
        'product_slug': 'eazeflow', 'intent': 'sales', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'Why should a CSC center or studio buy EazeFlow instead of free online PDF sites?',
        'alternative_phrasings': ['EazeFlow vs ilovepdf or free tools', 'Why pay for EazeFlow?'],
        'synonyms': ['ilovepdf', 'free sites', 'ads', 'privacy'],
        'short_answer': 'Free ad-supported sites leak citizen Aadhaar/exam PDFs to third-party servers, impose rate limits, and break offline — EazeFlow Premium runs 100+ fast utilities locally offline for just ₹149.',
        'detailed_answer': 'Bulk passport sizing + exact-KB targeting pays back immediately at busy CSC counters.'
    },
    {
        'product_slug': 'eazeflow', 'intent': 'troubleshooting', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'How to solve compressed PDF/image losing too much clarity in EazeFlow?',
        'alternative_phrasings': ['EazeFlow compressed photo blurry', 'Best target KB settings'],
        'synonyms': ['blurry', 'quality', 'dpi'],
        'short_answer': 'Check that source DPI/dimensions meet minimum portal ratios before setting aggressive low KB caps, and try smart quantization or slight dimension resize before lowering JPEG quality.',
        'detailed_answer': 'Use lossless/medium compression presets whenever the portal allows 50–100 KB.'
    },
    {
        'product_slug': 'eazeflow', 'intent': 'comparison', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'Compare EazeFlow Starter vs Pro vs Premium.',
        'alternative_phrasings': ['Difference between EazeFlow plans'],
        'synonyms': ['compare', 'starter', 'pro', 'premium'],
        'short_answer': 'Starter ₹49 = 30 Web tools; Pro ₹99 = 75 Web+Windows tools; Premium ₹149 = 100+ tools including full Offline Windows Workstation.',
        'detailed_answer': 'Check the live verified pricing matrix below for full comparison.'
    },

    # ---------------- WEB SERVICES & CORPORATE (10 Q&As) ----------------
    {
        'product_slug': 'web_services', 'intent': 'pricing', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'How does KDR quote pricing for custom websites and web applications?',
        'alternative_phrasings': ['What is the price of website development?', 'How much does KDR charge for a school website?'],
        'synonyms': ['website price', 'quotation', 'milestone', 'charges'],
        'short_answer': 'KDR Web Services uses Custom Milestone Quotations scoped around page count, CMS/dynamic workflows, hosting, SSL, and integrations rather than arbitrary flat packages.',
        'detailed_answer': 'Collect customer requirements (institution type, dynamic modules, domain status, VidyaFlow bundle interest) before issuing a written milestone proposal.'
    },
    {
        'product_slug': 'web_services', 'intent': 'feature', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'Who owns the domain name and how do delivery timelines and handover work?',
        'alternative_phrasings': ['Website delivery time and domain ownership', 'Do clients own their domain with KDR Web Services?'],
        'synonyms': ['domain ownership', 'timeline', 'handover', 'weeks'],
        'short_answer': 'Typical brochure/school websites launch in 1–2 weeks (custom apps in 3–4+ weeks after content sign-off), and client-funded domains remain owned by the client with full credential handover.',
        'detailed_answer': 'KDR configures Cloudflare CDN, TLS/SSL certificates, Nginx security headers, and VPS deployment transparently.'
    },
    {
        'product_slug': 'web_services', 'intent': 'feature', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'What is included in KDR website maintenance plans?',
        'alternative_phrasings': ['Website maintenance AMC scope', 'Does KDR maintain hosted websites?'],
        'synonyms': ['maintenance', 'ssl', 'backups', 'uptime'],
        'short_answer': 'Maintenance includes uptime monitoring, TLS/SSL renewal checks, scheduled backups, OS/security patches, and minor routine text/notice updates.',
        'detailed_answer': 'Major new feature modules or complete visual redesigns are scoped separately.'
    },
    {
        'product_slug': 'web_services', 'intent': 'sales', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'How do we pitch the School Website + VidyaFlow bundle?',
        'alternative_phrasings': ['School Website + VidyaFlow combo benefits'],
        'synonyms': ['school website bundle', 'cbse disclosure'],
        'short_answer': 'Give schools one partner for CBSE Mandatory Public Disclosure website, online admission inquiries, VidyaFlow ERP (₹3,999–₹9,999/yr), and promotional EazeFlow bundle access.',
        'detailed_answer': 'Saves principals from coordinating separate freelance web designers and ERP vendors.'
    },
    {
        'product_slug': 'web_services', 'intent': 'pricing', 'language': 'hi_en', 'fact_status': 'available',
        'canonical_question': 'Website banwane ka kharch aur delivery timeline kya hoti hai?',
        'alternative_phrasings': ['School website banane me kitna paisa aur time lagta hai?'],
        'synonyms': ['kitna paisa', 'time lagta', 'website rate'],
        'short_answer': 'Website pricing fixed blind package ke bajay **Custom Milestone Quotation** par hoti hai; standard school/business site 1–2 weeks me aur custom portals 3–4+ weeks me deliver hote hain.',
        'detailed_answer': 'Client domain apne naam par own karta hai aur School Website + VidyaFlow combo par bundled onboarding milta hai.'
    },
    {
        'product_slug': 'corporate', 'intent': 'factual', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'What products and services does KDR Softwares offer?',
        'alternative_phrasings': ['KDR Softwares company overview', 'List all KDR products'],
        'synonyms': ['ecosystem', 'indore', 'portfolio'],
        'short_answer': 'KDR Softwares (Indore) builds 4 core software products — CardFlow, VidyaFlow, PrintFlow, EazeFlow — plus 4 Web Services & engineering practices.',
        'detailed_answer': (
            '1. **CardFlow:** Multi-organization ID card data & Biometric Photo QA SaaS.\n'
            '2. **VidyaFlow:** School management ERP (SIS, Attendance alerts, Fee QR POS, CBSE Exams).\n'
            '3. **PrintFlow:** Editable PDF data-merge, QR/barcode & 10-up/25-up PVC print imposition.\n'
            '4. **EazeFlow:** Document/image compression, Passport Studio & offline Windows utilities.\n'
            '5. **Web Services & Engineering (4 Core Services):** Web/App Development, Maintenance & Care, Software/ERP Solutions, and AI Business Automation.'
        ),
    },
    {
        'product_slug': 'corporate', 'intent': 'objection', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'How to answer "Your software is expensive" across KDR products?',
        'alternative_phrasings': ['Customer says KDR software price is high', 'Budget objection'],
        'synonyms': ['expensive', 'costly', 'budget', 'high price'],
        'short_answer': 'Break pricing down to daily ROI: VidyaFlow Starter is under ₹11/day (₹3,999/yr), PrintFlow starts at ₹49, EazeFlow at ₹49, and CardFlow\'s ₹4,999 one-time setup pays back in saved manual reprint hours.',
        'detailed_answer': 'Direct prospects matching smaller scopes to PrintFlow Silver (₹49) or EazeFlow Starter (₹49) so they start with zero friction.'
    },
    {
        'product_slug': 'corporate', 'intent': 'objection', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'How to answer "Can we see a demo first?" or "We need custom features"?',
        'alternative_phrasings': ['Prospect wants free trial or custom modifications'],
        'synonyms': ['demo', 'trial', 'custom changes'],
        'short_answer': 'Offer a 15–20 minute live guided walkthrough with sample files (and CardFlow guest sandbox), while clearly quoting custom requests as separate scoped milestones.',
        'detailed_answer': 'Never verbally guarantee unapproved roadmap timelines during a demo call.'
    },
    {
        'product_slug': 'corporate', 'intent': 'factual', 'language': 'hi_en', 'fact_status': 'available',
        'canonical_question': 'KDR Softwares kaunse products banata hai?',
        'alternative_phrasings': ['KDR Softwares ke baare me batao Hinglish me'],
        'synonyms': ['kaunse products', 'kdr kya karta'],
        'short_answer': 'KDR Softwares (Indore) 4 software products — CardFlow, VidyaFlow, PrintFlow, EazeFlow — aur custom Web Services provide karta hai.',
        'detailed_answer': 'Yeh sabhi products schools, ID card printing agencies, photo studios aur CSC/business teams ke liye design kiye gaye hain.'
    },
    {
        'product_slug': 'corporate', 'intent': 'support', 'language': 'en', 'fact_status': 'available',
        'canonical_question': 'What is the KDR Softwares source-of-truth priority when docs conflict?',
        'alternative_phrasings': ['How does KDR handle conflicting documentation?'],
        'synonyms': ['conflict', 'source of truth', 'hierarchy'],
        'short_answer': 'Hierarchy: 1. Verified Production -> 2. Approved Docs -> 3. Approved Pricing/Policy (`KMPricingPlan`) -> 4. Verified Source Code -> 5. Historical Docs -> 6. Unverified Assumptions. Conflicts are always flagged in KMConflictRecord.',
        'detailed_answer': 'When any sources disagree, administrators resolve them formally in the KM Conflicts panel rather than letting the assistant guess.'
    },
]


class Command(BaseCommand):
    help = 'Seed enterprise Answer Templates, 65+ Predefined Q&As, Sales Objection Playbooks, and Conflict Registry entries.'

    def handle(self, *args, **options):
        now = timezone.now()

        # Ensure optimal default KMAIConfig thresholds
        cfg = KMAIConfig.objects.first() or KMAIConfig.objects.create()
        if not cfg.confidence_threshold:
            cfg.confidence_threshold = 0.42
        cfg.enable_hinglish = True
        cfg.save(update_fields=['confidence_threshold', 'enable_hinglish', 'updated_at'])

        # 1. Seed Answer Templates
        tpl_map: dict[str, KMAnswerTemplate] = {}
        tpl_count = 0
        for t in TEMPLATES:
            obj, _ = KMAnswerTemplate.objects.update_or_create(
                slug=t['slug'],
                defaults={
                    'name': t['name'],
                    'intent': t['intent'],
                    'description': t['description'],
                    'structure_markdown': t['structure_markdown'],
                    'required_sections': t['required_sections'],
                    'forbidden_claims': t['forbidden_claims'],
                    'is_active': True,
                    'is_verified': True,
                    'approval_status': 'approved',
                },
            )
            tpl_map[t['intent']] = obj
            tpl_count += 1

        # 2. Ensure core collections exist
        overview_col, _ = KMCollection.objects.get_or_create(
            slug='products-overview',
            defaults={'name': 'Products & Solutions Overview', 'icon': 'Layers', 'visibility': 'company_wide'},
        )
        sales_col, _ = KMCollection.objects.get_or_create(
            slug='sales-playbooks',
            defaults={'name': 'Sales Playbooks & Objection Handling', 'icon': 'MessageSquare', 'visibility': 'company_wide'},
        )

        # 3. Seed Governance Articles
        art_count = 0
        for a in NEW_ARTICLES:
            col = overview_col if a['collection_slug'] == 'products-overview' else sales_col
            obj, _ = KMArticle.objects.update_or_create(
                slug=a['slug'],
                defaults={
                    'title': a['title'],
                    'summary': a['summary'],
                    'collection': col,
                    'record_type': a['record_type'],
                    'product_slug': a['product_slug'],
                    'status': 'published',
                    'approval_status': 'approved',
                    'approved_at': now,
                    'is_verified': True,
                    'verified_at': now,
                    'visibility': 'company_wide',
                    'tags': [a['product_slug'], a['record_type'], 'verified'],
                    'synonyms': a['synonyms'],
                    'customer_audience': a['customer_audience'],
                    'language': 'en',
                    'source_name': a['source_name'],
                    'source_type': 'official_doc',
                    'source_hierarchy_rank': a['source_hierarchy_rank'],
                    'draft_content': a['content'],
                    'published_content': a['content'],
                    'word_count': len(a['content'].split()),
                },
            )
            art_count += 1

        # 4. Seed Sales Objection Articles + KMSalesPlaybook
        obj_count = 0
        for o in OBJECTION_ARTICLES:
            md = (
                f"# {o['title']}\n\n"
                f"**Customer Objection:** > {o['objection_text']}\n\n"
                f"## Recommended Verified Sales Response\n\n{o['recommended_response']}\n"
            )
            KMArticle.objects.update_or_create(
                slug=o['slug'],
                defaults={
                    'title': o['title'],
                    'summary': o['summary'],
                    'collection': sales_col,
                    'record_type': 'objection',
                    'product_slug': o['product_slug'],
                    'status': 'published',
                    'approval_status': 'approved',
                    'approved_at': now,
                    'is_verified': True,
                    'verified_at': now,
                    'visibility': 'company_wide',
                    'tags': [o['product_slug'], 'objection', 'sales'],
                    'source_name': 'KDR Sales Enablement Matrix',
                    'source_type': 'sales_playbook',
                    'source_hierarchy_rank': 2,
                    'draft_content': md,
                    'published_content': md,
                    'word_count': len(md.split()),
                },
            )
            KMSalesPlaybook.objects.update_or_create(
                title=o['title'][:200],
                defaults={
                    'product_slug': o['product_slug'],
                    'entry_type': 'objection',
                    'objection_category': 'Commercial / Product Counter',
                    'customer_statement': o['objection_text'],
                    'recommended_response': o['recommended_response'],
                    'supporting_facts': 'Verified KM fact alignment and transparent INR pricing registry.',
                    'last_verified_at': now,
                    'approval_status': 'approved',
                },
            )
            obj_count += 1

        # 5. Seed Predefined Q&As (65+)
        qa_count = 0
        for q in PREDEFINED_QAS:
            tpl = tpl_map.get(q['intent'], tpl_map.get('factual'))
            KMPredefinedQA.objects.update_or_create(
                product_slug=q['product_slug'],
                canonical_question=q['canonical_question'],
                defaults={
                    'intent': q['intent'],
                    'alternative_phrasings': q['alternative_phrasings'],
                    'synonyms': q['synonyms'],
                    'language': q['language'],
                    'short_answer': q['short_answer'],
                    'detailed_answer': q['detailed_answer'],
                    'template': tpl,
                    'confidence_requirement': 0.70,
                    'fact_status': q['fact_status'],
                    'approval_status': 'approved',
                    'is_verified': True,
                    'is_active': True,
                    'approved_at': now,
                },
            )
            qa_count += 1

        # 6. Seed Explicit Conflict Registry Entries (preserving open status if already resolved/created)
        conflict_count = 0
        for c in CONFLICTS:
            KMConflictRecord.objects.get_or_create(
                title=c['title'],
                defaults={
                    'product_slug': c['product_slug'],
                    'conflict_type': c['conflict_type'],
                    'field_or_topic': c['field_or_topic'],
                    'source_a_label': c['source_a_label'],
                    'source_a_value': c['source_a_value'],
                    'source_a_rank': c['source_a_rank'],
                    'source_b_label': c['source_b_label'],
                    'source_b_value': c['source_b_value'],
                    'source_b_rank': c['source_b_rank'],
                    'severity': c['severity'],
                    'status': 'open',
                    'recommended_truth': c['recommended_truth'],
                    'detected_by': 'phase2_audit',
                },
            )
            conflict_count += 1

        stats = rebuild_km_index()
        self.stdout.write(
            self.style.SUCCESS(
                f'KM Intelligence seeded: {tpl_count} templates, {art_count} articles, '
                f'{obj_count} objection playbooks, {qa_count} Predefined Q&As, {conflict_count} conflicts tracked, '
                f"{stats['chunks_indexed']} chunks indexed."
            )
        )
