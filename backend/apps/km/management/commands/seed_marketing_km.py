"""
Reorganizes KM collections into Marketing & Sales Knowledge Hub vs Restricted Technical Docs,
and seeds verified KDR product knowledge, active approved pricing, historical pricing archive,
feature availability, sales playbooks, objections, FAQs, comparisons, and use cases.
"""

from datetime import timedelta
from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.km.models import (
    KMArticle,
    KMCollection,
    KMCustomerFAQ,
    KMPricingPlan,
    KMProductFeature,
    KMSalesPlaybook,
    KMRevision,
    KMUseCase,
)
from apps.panel_auth.permissions import ensure_default_panel_roles


class Command(BaseCommand):
    help = 'Transforms KM into Marketing & Sales Knowledge Hub and seeds verified product/pricing data.'

    def handle(self, *args, **options):
        now = timezone.now()
        review_due = now + timedelta(days=90)

        ensure_default_panel_roles()

        # 1. Segregate technical/infrastructure records into Restricted Technical Space
        tech_types = {
            'tech_doc', 'architecture', 'api_ref', 'db_model', 'infrastructure',
            'deployment', 'config', 'troubleshooting', 'incident', 'decision',
        }
        tech_col_slugs = {'architecture', 'apis', 'database', 'infrastructure', 'deployments', 'config', 'troubleshooting', 'incidents', 'decisions'}
        KMCollection.objects.filter(slug__in=tech_col_slugs).update(visibility='restricted')
        restricted_moved = KMArticle.objects.filter(record_type__in=tech_types).update(visibility='restricted')
        self.stdout.write(f'Moved {restricted_moved} technical/infra articles to Restricted visibility.')

        # 2. Create Marketing & Sales primary collections
        marketing_collections = [
            ('mkt-products', 'Products & Portfolio', 'Verified product overviews, pitches, audiences, and status for all KDR products.', 'Package', 1),
            ('mkt-comparisons', 'Product Comparisons & Bundles', 'Clear comparisons (CardFlow vs PrintFlow) and verified cross-sell bundles.', 'Scale', 2),
            ('mkt-playbooks', 'Sales Playbooks & Scripts', 'Discovery questions, demo walkthroughs, closing guidance, and renewal scripts.', 'BookOpen', 3),
            ('mkt-offers', 'Offers, Promotions & Brand', 'Active promotional rules, brand tone, logo usage, and competitive positioning.', 'Tag', 4),
        ]
        col_map = {}
        for slug, name, desc, icon, order in marketing_collections:
            col, _ = KMCollection.objects.get_or_create(
                slug=slug,
                defaults={
                    'name': name,
                    'description': desc,
                    'icon': icon,
                    'display_order': order,
                    'is_system': True,
                    'visibility': 'company_wide',
                },
            )
            col_map[slug] = col

        # 3. Seed Marketing Product Overview & Comparison & Brand Articles
        articles_spec = [
            {
                'slug': 'cardflow-sales-overview',
                'title': 'CardFlow — Product Overview & Agency Sales Guide',
                'record_type': 'product_overview',
                'product_slug': 'cardflow',
                'collection': col_map['mkt-products'],
                'summary': 'ID-card data management platform for printing agencies managing schools, colleges, and enterprise rosters across desktop & Android.',
                'tags': ['cardflow', 'id-card', 'agency', 'android', 'desktop'],
                'content': """# CardFlow — Sales & Marketing Overview

**Primary Value Proposition:** *Every Institution. Every Record. Organized.*
CardFlow helps commercial ID-card printing agencies collect, verify, organize, and export institutional record tables & linked portrait photos cleanly without messy spreadsheets or mismatched WhatsApp photos.

## Target Customers
- Commercial ID-card printing agencies handling schools, colleges, and corporate staff badges.
- Educational institutions collecting student/staff ID-card data from multiple classes/departments.

## Verified Scope & Limits
- Up to **10 Admins per organization** and **100 Assistants per Admin** (hierarchical Owner -> Admin -> Assistant delegation).
- Flexible data tables up to **5,000 records** and **30 custom fields per table**.
- Dedicated **Photo Field** tying each student/staff portrait directly to its record ID (no manual filename guessing).
- Bulk import/export: CSV, XLSX, Google Sheets workflows, DOCX/PDF export bundles, and ZIP photo archives.
- Multi-platform: Desktop application + Android mobile companion (~75% mobile feature parity).

## Clear Boundary (Do Not Overclaim)
- CardFlow **manages ID-card data, photos, and verification workflows**. It does **not** perform pre-press CorelDRAW/PDF imposition layouts on its own — recommend **PrintFlow** alongside CardFlow when an agency needs automated template population from CardFlow data.
""",
            },
            {
                'slug': 'vidyaflow-sales-overview',
                'title': 'VidyaFlow — Smart School Management Sales Guide',
                'record_type': 'product_overview',
                'product_slug': 'vidyaflow',
                'collection': col_map['mkt-products'],
                'summary': 'Unified Django + React + PostgreSQL school ERP covering admissions, attendance, fee receipts, exams, timetables, and parent communication.',
                'tags': ['vidyaflow', 'school', 'erp', 'fees', 'attendance'],
                'content': """# VidyaFlow — School Management Platform

**Primary Value Proposition:** *One School. One Intelligent System.*
VidyaFlow replaces scattered paper registers and fee books for K-12 schools, coaching centers, and multi-campus trusts across India.

## Target Customers
- Primary & K-12 Schools (300 to 2,000+ students).
- Coaching institutes & multi-campus educational trusts.

## Core Verified Modules (Available)
- Student admissions & guardian directory.
- Fee counter, installment tracking, POS receipt generation, and pending dues alerts.
- Daily class attendance marking with absence SMS notification workflows.
- Examination marks entry & board-pattern report card batch PDF export.
- Timetable & teacher conflict detection, Role-based access (Principal / Clerk / Faculty).

## Ecosystem Integration
- Exports student/staff directories cleanly for **CardFlow** institutional ID-card workflows.
""",
            },
            {
                'slug': 'printflow-sales-overview',
                'title': 'PrintFlow — Automated ID Card Generation Sales Guide',
                'record_type': 'product_overview',
                'product_slug': 'printflow',
                'collection': col_map['mkt-products'],
                'summary': 'Automated editable-PDF template mapping and batch PVC card generation studio complementing CardFlow.',
                'tags': ['printflow', 'printing', 'pdf', 'barcode', 'imposition'],
                'content': """# PrintFlow — ID Card Design & Generation Workflow

**Primary Value Proposition:** Stop manual copy-pasting of hundreds of student names and photos into ID-card templates.

## How It Works
1. Operator uploads an **editable PDF design** created in their preferred design tool.
2. PrintFlow detects text placeholders and portrait bounding boxes automatically.
3. Map detected fields cleanly to CSV or CardFlow data columns + linked portrait ZIP.
4. Generate high-resolution single proofs, dynamic 1D Barcodes / 2D QR codes, or **10-up / 25-up PVC imposition sheets** (Gold & Platinum tiers).

## Clear Limitations (Do Not Overclaim)
- PrintFlow is a **template-binding and batch generation/imposition engine**, not a freeform vector graphic illustration suite like CorelDRAW or Illustrator. Designs are created in editable PDF format first and uploaded into PrintFlow for automation.
""",
            },
            {
                'slug': 'eazeflow-sales-overview',
                'title': 'EazeFlow — 100-Utility Productivity Suite Sales Guide',
                'record_type': 'product_overview',
                'product_slug': 'eazeflow',
                'collection': col_map['mkt-products'],
                'summary': 'Fast online + offline Windows utility collection for passport cropping, target-KB compression, format conversion, and PDF tasks.',
                'tags': ['eazeflow', 'utilities', 'offline', 'windows', 'passport'],
                'content': """# EazeFlow — Everyday Image, Document & Print Utilities

**Primary Value Proposition:** Replace dozens of ad-ridden free converter websites with one clean, fast toolkit available online and offline on Windows.

## Ideal Buyers
- Photo studios, CSC centers, cyber cafes, school clerks, and DTP shops.

## Tier Breakdown (Exact Verified Counts)
- **Starter (₹49):** 30 essential image/file/document utilities on web.
- **Professional (₹99):** 75 utilities + Windows desktop app with offline execution for supported local tools.
- **Premium (₹149):** Full 100-utility toolkit with priority online + offline access.
""",
            },
            {
                'slug': 'kdr-web-services-overview',
                'title': 'KDR Web Services — Websites, Hosting & Maintenance Guide',
                'record_type': 'product_overview',
                'product_slug': 'web_services',
                'collection': col_map['mkt-products'],
                'summary': 'Custom business websites, school portals, domain/SSL setup, deployment, and ongoing SLA maintenance.',
                'tags': ['web', 'services', 'custom', 'hosting', 'maintenance'],
                'content': """# KDR Web Services & Custom Engineering

## Service Scope
- **School & Institutional Websites:** Fast mobile-first sites with inquiry capture, notice boards, and VidyaFlow portal links.
- **Corporate Business Websites & Custom Web Apps:** Full-stack React + Django + PostgreSQL systems billed by transparent **Milestone Quotations** with full source code ownership.
- **Managed Hosting & Maintenance:** SSL hardening, DNS/Cloudflare setup, scheduled database backups, uptime checks, and SLA support.
""",
            },
            {
                'slug': 'comparison-cardflow-vs-printflow',
                'title': 'Product Comparison: CardFlow vs PrintFlow (and Combined Workflow)',
                'record_type': 'comparison',
                'product_slug': 'cardflow',
                'collection': col_map['mkt-comparisons'],
                'summary': 'Side-by-side comparison explaining what CardFlow manages vs what PrintFlow generates, and when to pitch both together.',
                'tags': ['comparison', 'cardflow', 'printflow', 'cross-sell'],
                'content': """# CardFlow vs PrintFlow — When to Pitch Which

| Dimension | CardFlow | PrintFlow |
|---|---|---|
| **Primary Job** | Multi-organization ID-card data collection, validation, photo binding & role hierarchy | Editable PDF template field mapping, barcode/QR injection & multi-up sheet generation |
| **Best User** | Printing agency owners managing multiple schools & collecting photos via assistants | Pre-press operators turning verified tables into ready-to-print PVC / A4 sheets |
| **Data Limits** | 5,000 rows/table, 30 fields/table, 10 Admins/org, 100 Assistants/admin | Consumes CSV exports or direct CardFlow bundles |
| **What It Does NOT Do** | Does not generate imposed PVC press sheets directly | Does not manage 100+ school field collectors on Android |

## Cross-Sell Recommendation
- Recommend **CardFlow + PrintFlow together** when a printing agency struggles with **both** chasing clean student photos/data from schools **and** wasting operator hours copy-pasting data into templates. CardFlow organizes the data upstream; PrintFlow automates production downstream.
""",
            },
            {
                'slug': 'kdr-brand-messaging-guidelines',
                'title': 'KDR Softwares — Approved Brand Messaging & Positioning Rules',
                'record_type': 'brand_guideline',
                'product_slug': 'corporate',
                'collection': col_map['mkt-offers'],
                'summary': 'Official tone, naming conventions, truthfulness rules, and quotation etiquette for marketing and sales communications.',
                'tags': ['brand', 'guidelines', 'messaging', 'compliance'],
                'content': """# KDR Brand Messaging & Honest Sales Policy

1. **Precision Over Hype:** Never promise unreleased features as already live. Always verify feature availability (`Available`, `Available with Limitations`, `Under Development`, `Planned`) before replying to prospects.
2. **Official Pricing Only:** Quote only prices marked **Approved & Current** in the KM Pricing module. Never apply unapproved discounts or quote historical pricing from old notes.
3. **Consent Respect in Mail:** Only send promotional marketing campaigns to opted-in contacts. Enquiries received on `kdrsoftwares.in` are transactional/sales follow-ups unless the customer opts into updates.
""",
            },
            {
                'slug': 'competitor-landscape-positioning',
                'title': 'Competitor Positioning: Why Schools & Agencies Choose KDR',
                'record_type': 'competitor',
                'product_slug': 'corporate',
                'collection': col_map['mkt-offers'],
                'summary': 'Ethical, fact-based positioning against manual Excel/WhatsApp workflows and bloated legacy ERPs.',
                'tags': ['competitor', 'positioning', 'value'],
                'content': """# Ethical Competitive Positioning

## Against Generic Spreadsheets + WhatsApp Collection (vs CardFlow)
- **Pain with spreadsheets:** Portrait filenames break (`IMG_0421.jpg` vs roll numbers), schools send unverified edits over WhatsApp, and no role boundaries exist.
- **KDR Advantage:** Structured 30-field tables, native record-bound photo field, Owner/Admin/Assistant delegation, and Android field capture.

## Against Bloated Expensive School ERPs (vs VidyaFlow)
- **Pain with complex ERPs:** Clerks abandon tools with 50 confusing screens and ₹30,000+ annual per-student pricing.
- **KDR Advantage:** Clean modern web UI starting at **₹3,999/year**, zero clerical bloat, fast receipt printing, and Board-ready marksheets.
""",
            },
        ]

        for spec in articles_spec:
            art, created = KMArticle.objects.update_or_create(
                slug=spec['slug'],
                defaults={
                    'title': spec['title'],
                    'record_type': spec['record_type'],
                    'product_slug': spec['product_slug'],
                    'collection': spec['collection'],
                    'summary': spec['summary'],
                    'tags': spec['tags'],
                    'draft_content': spec['content'],
                    'published_content': spec['content'],
                    'status': 'published',
                    'approval_status': 'published',
                    'visibility': 'company_wide',
                    'is_verified': True,
                    'verified_at': now,
                    'last_reviewed_at': now,
                    'next_review_at': review_due,
                },
            )
            art.update_word_count()
            art.save(update_fields=['word_count'])
            if created:
                KMRevision.objects.create(
                    article=art,
                    version=1,
                    title=art.title,
                    summary=art.summary,
                    content=art.published_content,
                    change_summary='Initial verified marketing knowledge seed',
                )

        # 4. Seed Official Approved Active Pricing + Archived Historical Pricing (Idempotent)
        active_plans = [
            # CardFlow Current Approved Plans (from live website/DB)
            ('cardflow', 'Starter', 'Single Agency', '₹499', 499, '+ ₹4,999 one-time setup', '₹4,999 one-time agency setup & workstation onboarding',
             ['Multi-organization workspaces', 'Data tables up to 5,000 records & 30 fields', 'Dedicated photo field & CSV/XLSX import', 'Owner & Admin hierarchy', 'Structured CSV + photo ZIP export'],
             'Up to 5,000 records & 30 fields per table', 'Owner + up to 10 Admins/org, 100 Assistants/admin', '5,000 records / table', 'Branded Android App add-on quoted separately upon verification', True),
            ('cardflow', 'Professional', 'Most Popular', '₹749', 749, '+ ₹4,999 one-time setup', '₹4,999 one-time agency setup & onboarding',
             ['Expanded multi-institution workspace capacity', 'CSV, XLSX, ZIP photo & Google Sheets workflows', 'Full Owner / Admin / Assistant delegation', 'Desktop App + Android Companion (~75% parity)', 'PrintFlow-compatible bundle export'],
             'Up to 5,000 records & 30 fields per table', '10 Admins / org, 100 Assistants / Admin', 'Multi-institution agency scale', 'Supports Desktop + Android Companion sync', True),
            ('cardflow', 'Business', 'High-Volume Print Hub', '₹999', 999, '+ ₹4,999 one-time setup', '₹4,999 one-time agency setup & priority onboarding',
             ['High-volume institutional workspace management', 'Full Owner / Admin / Assistant delegation', 'DOCX / PDF + batch import/export workflows', 'Desktop + Android multi-team sync', 'Priority support'],
             'Commercial agency volume', 'Full hierarchy at scale', 'Unlimited institutions within plan scope', 'Priority onboarding support', True),

            # VidyaFlow Current Approved Plans
            ('vidyaflow', 'Starter', 'Primary / Coaching', '₹3,999', 3999, 'per school / annual', '₹0 / Included',
             ['Student admissions & guardian directory', 'Digital fee receipts & installment tracking', 'Daily class attendance registers', 'Notice circulars & student ID exports'],
             'Essential office modules', 'Principal + Clerk + Staff roles', 'Single school / coaching campus', 'Annual renewal at standard rate', True),
            ('vidyaflow', 'Professional', 'Most Popular', '₹6,999', 6999, 'per school / annual', '₹0 / Included',
             ['All Starter features + unlimited terms', 'Automated absence & fee SMS queue alerts', 'CBSE / State board report card batch PDF', 'Timetable & teacher conflict detection', 'Pending dues ledger & reminders'],
             'Full K-12 campus suite', 'Multi-role campus access', 'Single school full capacity', 'SMS gateway credits billed by provider', True),
            ('vidyaflow', 'Enterprise', 'Multi-Campus / Trust', '₹9,999', 9999, 'per campus / annual', 'Custom migration included if scoped',
             ['Centralized multi-branch analytics', 'Principal / Clerk / Faculty granular RBAC', 'Legacy register data migration', 'CardFlow ID-card export integration', 'Dedicated onboarding & SLA support'],
             'Multi-branch trust tier', 'Multi-campus roles', 'Per campus license', 'Multi-campus custom onboarding', True),

            # PrintFlow Current Approved Plans
            ('printflow', 'Silver', 'Design Operator', '₹49', 49, 'starter plan', '₹0',
             ['Editable PDF template upload & text detection', 'Precision coordinate text & photo binding', 'CSV & CardFlow bundle ingestion', 'Single-card high-resolution proof export'],
             'Single-card proofs (no batch imposition sheet)', '1 operator workspace', 'Standard operator usage', 'Upgrade to Gold for 10-up/25-up sheets', True),
            ('printflow', 'Gold', 'Most Popular', '₹69', 69, 'studio plan', '₹0',
             ['Everything in Silver edition', 'Dynamic 1D Barcode & 2D QR generation', '10-up / 25-up PVC sheet imposition', 'Front + back duplex pairing & crop marks'],
             'Full studio imposition & duplexing', 'Studio license', 'Production sheet batches', 'Best seller for PVC print shops', True),
            ('printflow', 'Platinum', 'Commercial Factory', '₹99', 99, 'pro facility plan', '₹0',
             ['Multi-operator press queue templates', 'Direct CardFlow real-time batch sync', 'Selective reprint batch generation', 'Custom press sheet sizing & RIP profiles'],
             'Factory-grade throughput', 'Multi-operator', 'Commercial production lines', 'Priority workflow engineering support', True),

            # EazeFlow Current Approved Plans
            ('eazeflow', 'Starter', '30 Utilities', '₹49', 49, 'starter plan', '₹0',
             ['Access to 30 essential productivity utilities', 'Image croppers & quick aspect-ratio tools', 'Image target-KB compressors', 'Everyday file & document converters'],
             'Web access only; limited to 30 tools', 'Single user', '30 Utilities', 'No Windows offline executable in Starter', True),
            ('eazeflow', 'Professional', 'Most Popular', '₹99', 99, 'Web + Windows application', '₹0',
             ['Access to 75 practical digital utilities', 'Web browser + Windows desktop application', 'Offline execution for supported local tools', 'Batch image compression & document tools'],
             'Up to 75 tools across Web & Windows', 'Single workstation + web', '75 Utilities', 'Includes offline Windows capability', True),
            ('eazeflow', 'Premium', '100 Utilities', '₹149', 149, 'Online + Offline access', '₹0',
             ['Full access to all 100 digital utilities', 'Online and offline Windows execution', 'High-speed batch image & PDF pipelines', 'Priority updates & customer support'],
             'Complete 100-utility unlock', 'Single workstation / shop', '100 Utilities', 'Recommended for CSCs & studio desks', True),

            # KDR Web Services
            ('web_services', 'Custom Website & Software', 'Milestone Delivery', 'Milestone Quotation', 0, 'milestone-based delivery', 'Scoped per proposal',
             ['Discovery & technical architecture blueprint', 'Custom React + Django + PostgreSQL implementation', 'Full source code ownership with zero per-seat lock-in', 'SSL deployment & post-launch support'],
             'Custom scoped deliverables', 'Client-owned deployment', 'Milestone deliverables', 'Requires technical scoping before quoting final INR amount', True),
        ]

        for prod, name, badge, price_disp, num_p, period, setup_disp, feats, limits, u_lim, cap_lim, promo, curr in active_plans:
            KMPricingPlan.objects.update_or_create(
                product_slug=prod,
                plan_name=name,
                is_current=True,
                defaults={
                    'badge': badge,
                    'price_display': price_disp,
                    'numeric_price': num_p,
                    'billing_period': period,
                    'setup_fee_display': setup_disp,
                    'included_features': feats,
                    'feature_limits': limits,
                    'user_limit': u_lim,
                    'capacity_limit': cap_lim,
                    'promotional_terms': promo,
                    'renewal_conditions': 'Standard annual/periodic renewal unless superseded by approved notice.',
                    'effective_date': now,
                    'is_active': True,
                    'approval_status': 'approved',
                    'verified_at': now,
                    'next_review_at': review_due,
                },
            )

        # Historical Archived Pricing Reference (clearly flagged inactive & non-current!)
        historical_plans = [
            ('vidyaflow', 'Starter (Historical Legacy)', 'ARCHIVED', '₹4,999', 4999, 'per school / year (superseded)', 'Up to 499 students (Legacy)', 'HISTORICAL: Superseded by current ₹3,999 Starter plan. Do not quote.'),
            ('vidyaflow', 'Professional (Historical Legacy)', 'ARCHIVED', '₹9,999', 9999, 'per school / year (superseded)', 'Up to 1,199 students (Legacy)', 'HISTORICAL: Superseded by current ₹6,999 Professional plan. Do not quote.'),
            ('vidyaflow', 'Business (Historical Legacy)', 'ARCHIVED', '₹16,999', 16999, 'per school / year (superseded)', 'Up to 1,999 students (Legacy)', 'HISTORICAL: Superseded by current ₹9,999 Enterprise tier. Do not quote.'),
            ('eazeflow', 'EazeFlow Legacy Tiers', 'ARCHIVED', '₹399–₹999', 399, 'historical annual reference (superseded)', 'Legacy pricing tier', 'HISTORICAL: Replaced by current ₹49 / ₹99 / ₹149 plans.'),
            ('printflow', 'PrintFlow Legacy Tier', 'ARCHIVED', '₹199/mo or ₹1,999/yr', 199, 'historical reference (superseded)', 'Legacy tier', 'HISTORICAL: Replaced by Silver ₹49 / Gold ₹69 / Platinum ₹99 structure.'),
        ]
        for prod, name, badge, price_disp, num_p, period, cap_lim, note in historical_plans:
            KMPricingPlan.objects.update_or_create(
                product_slug=prod,
                plan_name=name,
                is_current=False,
                defaults={
                    'badge': badge,
                    'price_display': price_disp,
                    'numeric_price': num_p,
                    'billing_period': period,
                    'capacity_limit': cap_lim,
                    'discount_notes': note,
                    'is_active': False,
                    'approval_status': 'archived',
                    'verified_at': now,
                },
            )

        # 5. Seed Product Features & Availability Registry (Idempotent)
        features_spec = [
            ('cardflow', 'Multi-Institution Workspaces', 'Data Organization', 'Separate isolated workspaces for each school/client an agency serves.', 'Agencies never mix student photos or records across schools.', 'available', '', ['Starter', 'Professional', 'Business']),
            ('cardflow', 'Flexible 30-Field Tables & 5,000 Rows', 'Tables & Limits', 'Create dynamic custom schemas per school with up to 30 fields and 5,000 records per table.', 'Matches every school ID layout without schema rigidness.', 'available_with_limitations', 'Maximum 5,000 records and 30 fields per table.', ['Starter', 'Professional', 'Business']),
            ('cardflow', 'Dedicated Record-Bound Photo Field', 'Media Handling', 'Portraits attach directly inside a dedicated photo column paired with record IDs.', 'Zero filename mismatch errors during mass card production.', 'available', '', ['Starter', 'Professional', 'Business']),
            ('cardflow', 'Role Delegation (Owner / Admin / Assistant)', 'Access Control', 'Up to 10 Admins per organization and up to 100 Assistants per Admin.', 'Allows schools/clients to assist with entry safely.', 'available_with_limitations', 'Strict cap: max 10 Admins/org, 100 Assistants/Admin.', ['Starter', 'Professional', 'Business']),
            ('cardflow', 'Android Companion App', 'Mobile Sync', 'Mobile data & photo collection app synchronized with agency desktop hub.', 'Field operators can capture portraits onsite at schools.', 'available_with_limitations', 'Approximately 75% feature parity with desktop edition; heavy batch administration runs on desktop.', ['Professional', 'Business']),
            ('cardflow', 'Direct Multi-Up PVC Sheet Imposition', 'Printing', 'Automated 10-up / 25-up Corel/press imposition directly from CardFlow.', 'Handled by sibling product PrintFlow rather than inside CardFlow.', 'discontinued', 'Not built directly into CardFlow; cross-sell PrintFlow for print imposition.', []),

            ('vidyaflow', 'Admissions & Student Directory', 'Core ERP', 'Digital student onboarding, roll allocation, and guardian records.', 'Replaces messy paper admission registers.', 'available', '', ['Starter', 'Professional', 'Enterprise']),
            ('vidyaflow', 'Fee Counter, Receipts & Pending Dues', 'Finance', 'POS-style fee collection supporting UPI/Cash/Card and installment reminders.', 'Zero manual daily tally discrepancies.', 'available', '', ['Starter', 'Professional', 'Enterprise']),
            ('vidyaflow', 'Attendance & Parent Absence Alerts', 'Attendance', 'Class roll call with automated absence SMS alert queue.', 'Improves parent trust and morning accountability.', 'available', 'Requires active SMS gateway credits configured for the school.', ['Professional', 'Enterprise']),
            ('vidyaflow', 'Board-Pattern Marks & Report Card PDF', 'Examinations', 'Weighted grading computation (CBSE/State pattern) with batch PDF generation.', 'Saves days of manual teacher report card preparation.', 'available', '', ['Professional', 'Enterprise']),
            ('vidyaflow', 'AI Predictive Dropout / Fee Analytics', 'AI Modules', 'Automated risk flagging based on attendance and dues trends.', 'Helps principals intervene early.', 'under_development', 'Currently in staged rollout; pitch core attendance/fee analytics first.', ['Enterprise']),

            ('printflow', 'Editable PDF Template Upload & Text Detection', 'Template Mapping', 'Parses editable PDF cards to identify variable text slots and portrait bounds.', 'Operators use existing editable PDF designs without re-building.', 'available', 'Requires vector/editable PDF input (not flattened raster-only JPGs).', ['Silver', 'Gold', 'Platinum']),
            ('printflow', '10-up / 25-up PVC Imposition & Duplexing', 'Pre-Press', 'Automated multi-up press sheet layout with crop marks & barcode/QR.', 'Prepares print-ready sheets in seconds.', 'available', '', ['Gold', 'Platinum']),
            ('printflow', 'Freeform Vector Illustration Editor', 'Design', 'Built-in full Illustrator/CorelDRAW vector drawing canvas.', 'Not included; PrintFlow binds data onto uploaded editable PDF designs.', 'planned', 'Use existing vector editor to create the editable PDF master first.', []),

            ('eazeflow', '30 / 75 / 100 Tiered Utility Toolkit', 'Utilities', 'Image cropping (passport sizes), target-KB compression, format conversion, PDF tools.', 'Stops dependency on spammy free web tools.', 'available', '', ['Starter', 'Professional', 'Premium']),
            ('eazeflow', 'Windows Desktop App with Offline Mode', 'Offline Execution', 'Local desktop execution without internet dependency for supported tools.', 'Essential for CSC centers and print shops with unstable connectivity.', 'available_with_limitations', 'Available in Professional (₹99) and Premium (₹149) tiers only; Starter is web-only.', ['Professional', 'Premium']),
        ]
        for prod, name, cat, desc, benefit, avail, lim, plans in features_spec:
            KMProductFeature.objects.update_or_create(
                product_slug=prod,
                name=name,
                defaults={
                    'category': cat,
                    'description': desc,
                    'customer_benefit': benefit,
                    'availability_status': avail,
                    'limitations': lim,
                    'applicable_plans': plans,
                    'approval_status': 'approved',
                    'verified_at': now,
                    'next_review_at': review_due,
                },
            )

        # 6. Seed Sales Playbooks & Objection Handling (Idempotent)
        playbooks = [
            ('objection', 'cardflow', 'Objection: "Why is there a ₹4,999 one-time setup fee?"', 'Pricing is too high',
             'Why do we need to pay ₹4,999 setup plus Starter/Pro/Business?',
             'The ₹4,999 setup covers complete initialization of your isolated agency workspace, workstation setup, database provisioning, and live onboarding so your team can start collecting clean multi-school data immediately without technical delays.',
             'Verified CardFlow pricing: ₹4,999 one-time setup + ₹499 Starter / ₹749 Pro / ₹999 Business.',
             'Setup fee is fixed across plans; never promise waiving it without Pricing Approver authorization.',
             'How many schools and average cards per season are you managing right now?'),
            ('objection', 'cardflow', 'Objection: "Does CardFlow also print / design the cards directly?"', 'We need a specific feature',
             'Can we design templates and export 10-up sheets directly inside CardFlow?',
             'CardFlow specializes in collecting, organizing, and verifying records and photos cleanly across 100+ assistants per admin. For automated editable-PDF mapping, barcodes, and 10-up PVC press sheets, we pair CardFlow directly with PrintFlow.',
             'CardFlow handles data & photos (5,000 rows / 30 fields); PrintFlow handles template binding & imposition.',
             'Do not promise native CorelDRAW/Photoshop plugins inside CardFlow.',
             'Do your designers already prepare editable PDF card templates before data arrives?'),
            ('objection', 'vidyaflow', 'Objection: "We already manage school fees and attendance in Excel/registers."', 'We already use another software',
             'Excel is free and our clerk already knows how to use it.',
             'Excel breaks when parents ask for instant printed fee receipts, absence SMS notifications, and Board-ready exam report cards without clerk overtime. VidyaFlow Starter starts at just ₹3,999/year and pays for itself in prevented receipt and tally errors.',
             'VidyaFlow plans start at ₹3,999/year (Starter), ₹6,999/year (Pro), and ₹9,999/campus (Enterprise).',
             'SMS credits require external SMS gateway activation.',
             'How many hours does your office staff spend reconciling fee registers and preparing exam results each term?'),
            ('discovery', 'corporate', 'Discovery Questions for Printing Agencies & Schools', 'Discovery',
             'Opening qualifying call',
             '1) Are you managing records for multiple client institutions (CardFlow/PrintFlow) or running one campus (VidyaFlow)?\n2) How are you currently receiving student photos and matching them to roll numbers?\n3) How many card batches or fee receipts do you process per season?',
             'Determines immediately whether the prospect belongs on CardFlow, PrintFlow, VidyaFlow, EazeFlow, or Custom Web Services.',
             'Verify actual student/table scale before recommending tier.',
             'Would a 10-minute live walkthrough of that exact workflow help your team evaluate?'),
            ('cross_sell', 'cardflow', 'Cross-Sell Play: Pitching PrintFlow to CardFlow Agencies', 'Cross-Sell',
             'Agency already convinced on CardFlow data management',
             'Once your CardFlow exports clean photos and verified Excel/CSV data, PrintFlow Gold (₹69) eliminates manual copy-pasting onto card designs by detecting your editable PDF fields and generating ready 10-up/25-up sheets automatically.',
             'PrintFlow Silver (₹49), Gold (₹69), Platinum (₹99).',
             'Confirm they export templates as editable PDF.',
             'How much time does your operator currently spend typing student names into ID-card templates?'),
        ]
        for et, prod, title, cat, stmt, resp, facts, lims, fq in playbooks:
            KMSalesPlaybook.objects.update_or_create(
                product_slug=prod,
                title=title,
                defaults={
                    'entry_type': et,
                    'objection_category': cat,
                    'customer_statement': stmt,
                    'recommended_response': resp,
                    'supporting_facts': facts,
                    'relevant_limitations': lims,
                    'followup_question': fq,
                    'approval_status': 'approved',
                    'last_verified_at': now,
                    'next_review_at': review_due,
                },
            )

        # 7. Seed Verified Customer FAQs (Idempotent)
        faqs = [
            ('cardflow', 'Pricing', 'What is the current pricing for CardFlow?', 'CardFlow requires a fixed ₹4,999 one-time setup fee plus Starter (₹499), Professional (₹749), or Business (₹999).', 'Professional', ['pricing', 'setup']),
            ('cardflow', 'Features', 'Does CardFlow support an Android mobile app?', 'Yes, CardFlow includes an Android companion app on Professional and Business tiers with ~75% mobile feature parity for field data & photo collection.', 'Professional', ['android', 'mobile']),
            ('cardflow', 'Limits', 'How many records, Admins, and Assistants does CardFlow support?', 'Up to 5,000 records and 30 custom fields per table, with up to 10 Admins per organization and up to 100 Assistants per Admin.', 'Business', ['limits', 'roles']),
            ('vidyaflow', 'Pricing', 'What are VidyaFlow annual plans?', 'Starter is ₹3,999/year, Professional is ₹6,999/year, and Enterprise is ₹9,999/campus/year.', 'Professional', ['pricing', 'school']),
            ('eazeflow', 'Offline', 'Does EazeFlow have an offline desktop app?', 'Yes. Professional (₹99, 75 utilities) and Premium (₹149, 100 utilities) include the Windows desktop application with offline execution for supported local tools. Starter (₹49) is web-only (30 tools).', 'Professional', ['offline', 'windows']),
            ('printflow', 'Workflow', 'Does PrintFlow replace CorelDRAW or Illustrator?', 'No. You design your master card in an editable PDF using your preferred design tool, upload it to PrintFlow, map fields to CardFlow/CSV data, and generate batches & 10-up sheets automatically.', 'Gold', ['design', 'pdf']),
        ]
        for prod, cat, q, a, plan, tags in faqs:
            KMCustomerFAQ.objects.update_or_create(
                product_slug=prod,
                question=q,
                defaults={
                    'category': cat,
                    'answer': a,
                    'related_plan_name': plan,
                    'tags': tags,
                    'visibility': 'company_wide',
                    'approval_status': 'approved',
                    'verified_at': now,
                    'next_review_at': review_due,
                },
            )

        # 8. Seed Illustrative Customer Use Cases (Idempotent)
        use_cases = [
            ('cardflow', 'Multi-School ID Printing Agency Onboarding 15 Schools', 'ID-Card Printing Agency (3-12 staff)',
             'Schools send WhatsApp zip photos that do not match admission spreadsheet rows, causing 20% reprint waste.',
             ['Multi-institution isolated workspaces', 'Record-bound photo field', 'Assistant role access for school coordinators'],
             'Eliminates mismatched photos and lets school staff verify spellings before production export.',
             'Set up 15 org workspaces -> assign school clerks as Assistants -> review -> export ZIP + CSV into PrintFlow.',
             'illustrative'),
            ('vidyaflow', 'K-12 School Digitizing Fee Counter & Report Cards', 'Private K-12 School (600-1,500 students)',
             'Long parent queues during quarterly fee deadlines and manual report card calculations taking teachers 2 weeks.',
             ['POS fee counter with receipt printing', 'Class attendance SMS queue', 'CBSE/Board marksheet batch PDF generator'],
             'Clean daily ledger reconciliation and same-day automated report card generation.',
             'Migrate class roster CSV -> configure fee heads -> train clerks in 1 day -> enable exam templates.',
             'illustrative'),
        ]
        for prod, title, ctype, prob, rfeats, ben, impl, cstype in use_cases:
            KMUseCase.objects.update_or_create(
                product_slug=prod,
                title=title,
                defaults={
                    'customer_type': ctype,
                    'problem_statement': prob,
                    'recommended_features': rfeats,
                    'expected_benefits': ben,
                    'implementation_approach': impl,
                    'case_study_type': cstype,
                    'approval_status': 'approved',
                    'verified_at': now,
                },
            )

        from apps.km.rag_engine import rebuild_km_index
        rebuild_km_index()

        self.stdout.write(
            self.style.SUCCESS(
                'Marketing & Sales KM Hub seeded: roles synced, restricted docs segregated, verified products/pricing/features/playbooks/FAQs active.'
            )
        )
