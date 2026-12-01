"""
Idempotent CMS defaults seeder matching KDR Softwares' verified approved content.
Preserves any already customized CMS rows.
"""

from django.core.management.base import BaseCommand
from django.utils import timezone
from apps.cms.models import (
    BlogArticle,
    BlogCategory,
    ConversionWidget,
    HomepageSection,
    MediaAsset,
    NavigationItem,
    Page,
    SEOConfiguration,
)


class Command(BaseCommand):
    help = "Seed baseline CMS sections, navigation, SEO configurations, media index, conversion widgets, and articles."

    def handle(self, *args, **options):
        now = timezone.now()

        # 1. Verified Built-in Brand Media Assets
        builtin_media = [
            (
                "kdr-hero-poster",
                "KDR Hero Poster WebP",
                "/hero-poster.webp",
                "image",
                "image/webp",
                1280,
                720,
                4106,
                "KDR Softwares workstation backdrop",
            ),
            (
                "kdr-philosophy-webp",
                "System Architecture Philosophy Graphic",
                "/philosophy-448.webp",
                "image",
                "image/webp",
                448,
                250,
                56192,
                "KDR Softwares System Architecture",
            ),
            (
                "kdr-logo-sm",
                "KDR Brand Monogram (Small WebP)",
                "/logo-sm.webp",
                "image",
                "image/webp",
                96,
                96,
                3176,
                "KDR Softwares emblem",
            ),
            (
                "og-default",
                "OG Card — KDR Softwares Home",
                "/og-image.png",
                "image",
                "image/png",
                1200,
                630,
                135160,
                "KDR Softwares OpenGraph preview card",
            ),
            (
                "og-cardflow",
                "OG Card — CardFlow",
                "/og-cardflow.png",
                "image",
                "image/png",
                1200,
                630,
                74620,
                "CardFlow ID Card Management social preview",
            ),
            (
                "og-vidyaflow",
                "OG Card — VidyaFlow",
                "/og-vidyaflow.png",
                "image",
                "image/png",
                1200,
                630,
                69798,
                "VidyaFlow School Management social preview",
            ),
            (
                "og-printflow",
                "OG Card — PrintFlow",
                "/og-printflow.png",
                "image",
                "image/png",
                1200,
                630,
                67680,
                "PrintFlow B2B Print Workflow social preview",
            ),
            (
                "og-eazeflow",
                "OG Card — EazeFlow",
                "/og-eazeflow.png",
                "image",
                "image/png",
                1200,
                630,
                68612,
                "EazeFlow Utilities social preview",
            ),
            (
                "og-services",
                "OG Card — Services Hub",
                "/og-services.png",
                "image",
                "image/png",
                1200,
                630,
                79175,
                "KDR Technology Services social preview",
            ),
            (
                "og-web-development",
                "OG Card — Website Development",
                "/og-web-development.png",
                "image",
                "image/png",
                1200,
                630,
                74075,
                "Website Development Service preview",
            ),
            (
                "og-custom-software",
                "OG Card — Custom Software",
                "/og-custom-software.png",
                "image",
                "image/png",
                1200,
                630,
                79901,
                "Custom Software Engineering preview",
            ),
            (
                "og-business-solutions",
                "OG Card — Business Solutions",
                "/og-business-solutions.png",
                "image",
                "image/png",
                1200,
                630,
                73785,
                "Business Technology Solutions preview",
            ),
            (
                "og-website-maintenance",
                "OG Card — Website Maintenance",
                "/og-website-maintenance.png",
                "image",
                "image/png",
                1200,
                630,
                73405,
                "Website Maintenance preview",
            ),
        ]
        for slug, title, url, mtype, mime, w, h, fsize, alt in builtin_media:
            MediaAsset.objects.get_or_create(
                slug=slug,
                defaults={
                    "title": title,
                    "external_url": url,
                    "media_type": mtype,
                    "mime_type": mime,
                    "width": w,
                    "height": h,
                    "file_size": fsize,
                    "alt_text": alt,
                },
            )

        # 2. All 11 Homepage Sections
        sections_seed = [
            (
                "hero",
                "Hero Section",
                1,
                True,
                {
                    "badge": "KDR Softwares • Products & Technology Solutions",
                    "headline": "Software Built for Real Operations.",
                    "subheadline": "We build focused software platforms—CardFlow, VidyaFlow, PrintFlow, and EazeFlow—alongside custom websites, enterprise software, and ongoing technical solutions.",
                    "primary_cta_label": "Explore Products",
                    "primary_cta_url": "/products",
                    "secondary_cta_label": "Contact Us",
                    "secondary_cta_url": "/#contact",
                    "poster_url": "/hero-poster.webp",
                    "video_url": "/hero-bg.mp4",
                },
            ),
            (
                "trust",
                "Why Choose & Trust Highlights",
                2,
                True,
                {
                    "badge": "Why KDR Softwares",
                    "heading": "Practical engineering focused on long-term reliability.",
                    "supporting_text": "Built directly alongside commercial print bureaus and school administration teams in India.",
                },
            ),
            (
                "about",
                "About & Engineering Philosophy",
                3,
                True,
                {
                    "badge": "About KDR Softwares",
                    "heading": "Software engineering & manufacturing precision across Madhya Pradesh.",
                    "description": "Founded by Pravaah and Roohi, KDR Softwares unites a 50-person core product & operations team alongside 50 marketing & outreach staff across Navlakha Indore HQ, Gandhinagar Bhopal, and our Jhilela Industrial Park facility near Dodi Village, Ashta.",
                    "image_url": "/company/about-studio.webp",
                    "cta_label": "Explore About KDR",
                    "cta_url": "/about/",
                },
            ),
            (
                "products",
                "Software Products Showcase",
                4,
                True,
                {
                    "badge": "Our Software Suite",
                    "heading": "Focused products for specialized operational workflows.",
                    "description": "Independent tools built to remove manual spreadsheet chaos, errors, and administrative bottlenecks.",
                },
            ),
            (
                "services",
                "Technology Services",
                5,
                True,
                {
                    "badge": "Engineering Services",
                    "heading": "Custom websites, tailored software, and dependable care.",
                    "description": "Full-stack delivery from React websites to PostgreSQL & Django business applications.",
                },
            ),
            (
                "statistics",
                "Impact Statistics",
                6,
                True,
                {
                    "badge": "Verified Operational Scale",
                    "heading": "Measured across active production workflows.",
                    "description": "100,000+ identity card records processed with clean data extraction and print bundles.",
                },
            ),
            (
                "portfolio",
                "Portfolio Highlights",
                7,
                True,
                {
                    "badge": "Deployments",
                    "heading": "Production platforms delivered across Indore and Madhya Pradesh.",
                    "description": "View case workflows spanning ID card production, campus administration, and custom software.",
                },
            ),
            (
                "pricing",
                "Pricing & Engagements",
                8,
                True,
                {
                    "badge": "Transparent Scope",
                    "heading": "Practical engagement models without SaaS bloat.",
                    "description": "Tailored product licensing and milestone-based engineering proposals.",
                },
            ),
            (
                "faq",
                "Frequently Asked Questions",
                9,
                True,
                {
                    "badge": "FAQ",
                    "heading": "Common questions answered clearly.",
                    "description": "Scope, workflows, CardFlow export formats, VidyaFlow setup, and support SLAs.",
                },
            ),
            (
                "contact",
                "Contact & Office Map",
                10,
                True,
                {
                    "badge": "Start a Conversation",
                    "heading": "Talk to our Navlakha, Indore engineering desk.",
                    "description": "Request a live 15-minute product demo or milestone project quote.",
                    "email": "contact@kdrsoftwares.in",
                    "support_email": "support@kdrsoftwares.in",
                    "phone": "+91 98932 71277",
                    "address": "Navlakha, Indore, Madhya Pradesh 452001",
                    "cta_label": "Send Project Enquiry",
                },
            ),
            (
                "footer",
                "Footer Settings",
                11,
                True,
                {
                    "brand_description": "Software products and practical business technology solutions built in Indore.",
                    "copyright_text": "© 2026 KDR Softwares. All rights reserved.",
                    "show_social_links": True,
                },
            ),
        ]

        for key, title, order, visible, payload in sections_seed:
            HomepageSection.objects.get_or_create(
                section_key=key,
                defaults={
                    "title": title,
                    "display_order": order,
                    "is_visible": visible,
                    "draft_visible": visible,
                    "status": "published",
                    "draft_payload": payload,
                    "published_payload": payload,
                    "published_at": now,
                },
            )

        # 3. Protected System Routes in Pages Module
        system_pages = [
            ("home", "Homepage", "Primary landing page for KDR Softwares"),
            (
                "products",
                "Products Hub",
                "Software suite showcase covering CardFlow, VidyaFlow, PrintFlow, EazeFlow",
            ),
            (
                "services",
                "Services Hub",
                "Websites, custom software engineering, automation & maintenance",
            ),
            (
                "portfolio",
                "Portfolio",
                "Selected production systems and software engineering deployments",
            ),
            (
                "blog",
                "Resources & Guides",
                "Implementation guides for agencies, schools, and growing businesses",
            ),
            (
                "privacy",
                "Privacy Policy",
                "Data protection and client confidentiality terms",
            ),
            ("terms", "Terms & Conditions", "Commercial licensing and milestone terms"),
        ]
        for slug, title, summary in system_pages:
            Page.objects.get_or_create(
                slug=slug,
                defaults={
                    "title": title,
                    "is_system_route": True,
                    "summary": summary,
                    "status": "published",
                    "published_at": now,
                },
            )

        # 4. Navigation Items
        header_nav = [
            ("header", "Home", "/", "Home page", 1),
            ("header", "Products", "/products/", "Our software platforms", 2),
            ("header", "Services", "/services/", "Websites & custom software", 3),
            ("header", "Tools", "/tools/", "Utility & Productivity Software", 4),
            ("header", "About", "/about/", "Engineering philosophy", 5),
            ("header_products", "CardFlow", "/products/cardflow/", "ID Card Data & Print Workflow", 1),
            ("header_products", "VidyaFlow", "/products/vidyaflow/", "School Administration & Fee System", 2),
            ("header_products", "PrintFlow", "/products/printflow/", "ID Card Sheet & Batch Photo Studio", 3),
            ("header_products", "EazeFlow", "/products/eazeflow/", "300+ Offline Desk Utilities", 4),
            ("footer_products", "CardFlow", "/products/cardflow/", "", 1),
            ("footer_products", "VidyaFlow", "/products/vidyaflow/", "", 2),
            ("footer_products", "PrintFlow", "/products/printflow/", "", 3),
            ("footer_products", "EazeFlow", "/products/eazeflow/", "", 4),
            ("footer_services", "Web Development", "/services/web-development/", "", 1),
            ("footer_services", "App Development", "/services/app-development/", "", 2),
            ("footer_services", "Software Development", "/services/custom-software/", "", 3),
            ("footer_services", "Business Automation", "/services/business-solutions/", "", 4),
            ("footer_tools", "CorelMate", "/tools/corelmate/", "", 1),
            ("footer_tools", "PDFsMate", "/tools/pdfsmate/", "", 2),
            ("footer_tools", "TaskMate", "/tools/taskmate/", "", 3),
            ("footer_tools", "FolderMate", "/tools/foldermate/", "", 4),
            ("footer_company", "Portfolio", "/portfolio/", "", 1),
            ("footer_company", "Resources & Guides", "/blog/", "", 2),
            ("footer_company", "Privacy Policy", "/privacy/", "", 3),
            ("footer_company", "Terms & Conditions", "/terms/", "", 4),
        ]
        if not NavigationItem.objects.exists():
            for loc, lbl, url, desc, order in header_nav:
                NavigationItem.objects.create(
                    location=loc,
                    label=lbl,
                    url=url,
                    description=desc,
                    display_order=order,
                    is_visible=True,
                    is_published=True,
                )
        else:
            # Normalize legacy non-trailing-slash default nav links safely
            for nav in NavigationItem.objects.all():
                if (
                    nav.url.startswith("/")
                    and not nav.url.startswith("/#")
                    and not nav.url.endswith("/")
                ):
                    nav.url = f"{nav.url}/"
                    nav.save(update_fields=["url", "updated_at"])

        # 5. SEO Configurations
        seo_defaults = [
            (
                "/",
                "Homepage",
                True,
                "KDR Softwares — Software Products & Business Technology Solutions",
                "Practical software products—CardFlow, VidyaFlow, PrintFlow, EazeFlow—alongside website development and custom software engineering in Indore.",
                "https://kdrsoftwares.in/og-image.png",
                "ProfessionalService",
            ),
            (
                "/products",
                "Products Hub",
                True,
                "Software Products — CardFlow, VidyaFlow, PrintFlow, EazeFlow | KDR Softwares",
                "Explore KDR Softwares specialized desktop and web tools for ID card agencies, schools, print automation, and spreadsheet cleanup.",
                "https://kdrsoftwares.in/og-image.png",
                "CollectionPage",
            ),
            (
                "/products/cardflow",
                "CardFlow Product",
                False,
                "CardFlow — Bulk ID Card Data Management & OCR Software | KDR Softwares",
                "Manage school rosters, extract photos from Word/Excel files, catch duplicates, and export CorelDRAW-ready bundles.",
                "https://kdrsoftwares.in/og-cardflow.png",
                "SoftwareApplication",
            ),
            (
                "/products/vidyaflow",
                "VidyaFlow Product",
                False,
                "VidyaFlow — Smart School Management & Fee Software | KDR Softwares",
                "Automate school admissions, daily attendance SMS alerts, fee receipts, timetables, and printable report cards.",
                "https://kdrsoftwares.in/og-vidyaflow.png",
                "SoftwareApplication",
            ),
            (
                "/products/printflow",
                "PrintFlow Product",
                False,
                "PrintFlow — ID Card Generation & Batch Photo Studio | KDR Softwares",
                "Generate print-ready A4/A3 ID card sheets from CardFlow, CorelMate, PDF or image templates and batch crop/edit portraits from ZIP, folder, Excel or Word.",
                "https://kdrsoftwares.in/og-printflow.png",
                "SoftwareApplication",
            ),
            (
                "/products/eazeflow",
                "EazeFlow Product",
                False,
                "EazeFlow — 300+ Offline Desk & File Automation Utilities | KDR Softwares",
                "Offline Windows suite offering 300+ fast utilities across spreadsheets, PDFs, photos, typing helpers, and OCR with zero cloud dependency.",
                "https://kdrsoftwares.in/og-eazeflow.png",
                "SoftwareApplication",
            ),
            (
                "/services",
                "Services Hub",
                True,
                "Web, App, Custom Software & Business Automation | KDR Softwares",
                "Web development, Android & desktop app development, custom software, and business automation services in Indore.",
                "https://kdrsoftwares.in/og-services.png",
                "Service",
            ),
            (
                "/services/web-development",
                "Web Development",
                False,
                "Web Development Company in Indore & India | KDR Softwares",
                "Fast React & TypeScript business websites, institutional web portals, and browser dashboards.",
                "https://kdrsoftwares.in/og-web-development.png",
                "Service",
            ),
            (
                "/services/app-development",
                "App Development",
                False,
                "Android & Desktop App Development Company India | KDR Softwares",
                "Offline-ready Android companion apps and native Windows desktop applications built with React Native and Electron.",
                "https://kdrsoftwares.in/og-services.png",
                "Service",
            ),
            (
                "/services/custom-software",
                "Software Development",
                False,
                "Software Development Company India | KDR Softwares",
                "Custom desktop and web platforms engineered with Python, Django, PostgreSQL, and React with 100% client ownership.",
                "https://kdrsoftwares.in/og-custom-software.png",
                "Service",
            ),
            (
                "/services/business-solutions",
                "Business Automation",
                False,
                "Business Automation Solutions India | KDR Softwares",
                "Automate messy spreadsheets, document extraction, validation pipelines, and WhatsApp/API workflows cleanly.",
                "https://kdrsoftwares.in/og-business-solutions.png",
                "Service",
            ),
            (
                "/blog",
                "Blog & Guides Hub",
                True,
                "Guides & Resources — ID Card Automation, School Software & Web | KDR Softwares",
                "Operational playbooks for ID card printing bureaus, Indian schools, and growing SMB websites.",
                "https://kdrsoftwares.in/og-image.png",
                "Blog",
            ),
        ]
        for path_str, label, protected, title, desc, og_img, stype in seo_defaults:
            canon_path = "/" if path_str == "/" else f"{path_str.rstrip('/')}/"
            canon_full = f"https://kdrsoftwares.in{canon_path}"
            old_non_slash = f"https://kdrsoftwares.in{path_str}"
            seo_obj, _ = SEOConfiguration.objects.get_or_create(
                route_path=path_str,
                defaults={
                    "page_label": label,
                    "is_protected_route": protected,
                    "seo_title": title,
                    "meta_description": desc,
                    "canonical_url": canon_full,
                    "og_title": title,
                    "og_description": desc,
                    "og_image_url": og_img,
                    "twitter_title": title,
                    "twitter_description": desc,
                    "twitter_image_url": og_img,
                    "schema_type": stype,
                    "status": "published",
                    "published_at": now,
                },
            )
            if path_str != "/" and seo_obj.canonical_url == old_non_slash:
                seo_obj.canonical_url = canon_full
                seo_obj.save(update_fields=["canonical_url", "updated_at"])

        # 6. Conversion Widgets
        widgets_seed = [
            (
                "whatsapp-desk",
                "whatsapp",
                "WhatsApp Business Desk",
                {
                    "phone_number": "+91 98932 71277",
                    "button_label": "WhatsApp Desk",
                    "default_message": "Hello KDR Softwares team, I would like to discuss software or website requirements.",
                    "destination_url": "https://wa.me/919893271277",
                    "dismissible": True,
                    "frequency_cap_hours": 24,
                },
            ),
            (
                "exit-intent-demo",
                "exit_intent",
                "Contextual Quick Enquiry Prompt",
                {
                    "headline": "Need a quick 15-minute walkthrough?",
                    "body_text": "Share your project scope or student/ID card volume for a clear tailored demo or quote.",
                    "button_label": "Book 15-Min Walkthrough",
                    "destination_url": "/#contact",
                    "target_pages": [
                        "/",
                        "/products/cardflow",
                        "/products/vidyaflow",
                        "/services/web-development",
                    ],
                    "frequency_cap_hours": 12,
                    "dismissible": True,
                },
            ),
            (
                "scroll-depth-cta",
                "scroll_prompt",
                "Scroll Engagement Prompt (55%)",
                {
                    "headline": "Explore how KDR Softwares fits your workflow",
                    "body_text": "Request pricing or speak directly with our Indore engineering team.",
                    "button_label": "Request Demo / Quote",
                    "destination_url": "/#contact",
                    "trigger_scroll_percent": 55,
                    "trigger_delay_seconds": 25,
                    "frequency_cap_hours": 24,
                    "dismissible": True,
                },
            ),
            (
                "announcement-bar",
                "announcement_bar",
                "Top Announcement Bar",
                {
                    "text": "CardFlow 2026 Season Intake Open — Clean CorelDRAW-ready ID card data workflows for printing agencies.",
                    "button_label": "Explore CardFlow",
                    "destination_url": "/products/cardflow",
                    "dismissible": True,
                    "frequency_cap_hours": 24,
                },
            ),
        ]
        for key, wtype, title, cfg in widgets_seed:
            ConversionWidget.objects.get_or_create(
                key=key,
                defaults={
                    "widget_type": wtype,
                    "title": title,
                    "draft_config": cfg,
                    "published_config": cfg,
                    "is_active": (wtype != "announcement_bar"),
                    "status": "published",
                },
            )

        # 7. Blog Categories & Seed Articles
        cat_ops, _ = BlogCategory.objects.get_or_create(
            slug="id-card-automation", defaults={"name": "ID Card & Print Workflows"}
        )
        cat_edu, _ = BlogCategory.objects.get_or_create(
            slug="school-erp", defaults={"name": "School Administration"}
        )
        cat_web, _ = BlogCategory.objects.get_or_create(
            slug="web-engineering", defaults={"name": "Web & Software Engineering"}
        )

        articles_seed = [
            (
                "id-card-agencies-eliminate-spreadsheet-photo-errors",
                "How ID Card Printing Agencies Eliminate Spreadsheet & Photo Errors During Peak School Season",
                cat_ops,
                "cardflow",
                "https://kdrsoftwares.in/og-cardflow.png",
                "Commercial agencies handle thousands of messy Word and Excel files each season. Structured ingestion, automated photo matching, and duplicate detection cut costly PVC reprints.",
                "<h2>Why Peak School Season Breaks Manual Spreadsheet Workflows</h2><p>Every spring, ID card bureaus receive raw rosters with mismatched roll numbers, spaces inside filenames, and photos embedded inside Word tables. Manual cleanup wastes days and causes misprints.</p><h3>Four Steps to Error-Free Output</h3><ul><li>Isolate each school in its own schema-validated workspace.</li><li>Extract embedded Word/Excel images programmatically into normalized filename maps.</li><li>Flag duplicate admissions before approval lock.</li><li>Export clean CSV datasets paired with verified photo archives ready for CorelDRAW Print Merge.</li></ul>",
                now,
            ),
            (
                "schools-replacing-paper-registers-campus-software-mp",
                "Why Schools in Indore & Bhopal Are Moving From Registers to Simple School Management Software",
                cat_edu,
                "vidyaflow",
                "https://kdrsoftwares.in/og-vidyaflow.png",
                "Practical campus software helps office staff manage admissions, fee receipts, attendance alerts, and exam report cards without heavyweight IT teams.",
                "<h2>Replacing Fragmented Registers Without IT Complexity</h2><p>Indian K-12 schools need fast office software that works reliably on standard office computers—simplifying fee collection receipts, SMS attendance notifications, and printable academic report cards.</p>",
                now,
            ),
            (
                "coreldraw-bulk-id-card-workflow-clean-data-export",
                "CorelDRAW Bulk ID Card Printing: How Clean Data Pipelines Cut Reprints & Turnaround Time",
                cat_ops,
                "printflow",
                "https://kdrsoftwares.in/og-printflow.png",
                "A practical guide for commercial printers on preparing CSV datasets, image paths, barcodes, and print sheet imposition for error-free CorelDRAW print merge runs.",
                "<h2>Common Failure Points Before CorelDRAW Print Merge</h2><p>Commercial print operators rarely lose time inside CorelDRAW itself; delays happen prior to merge when CSV rows contain trailing whitespace, missing image extensions (.jpg vs .jpeg), or mismatched admission IDs.</p><h3>Bridging Clean Data With Automated Sheet Imposition</h3><ul><li>Standardize column headers before running Print Merge templates.</li><li>Ensure every photo reference points to a verified, uniform portrait aspect ratio.</li><li>Run automated duplicate checks on roll numbers before sheet imposition.</li></ul>",
                now,
            ),
            (
                "business-school-website-development-india-guide",
                "What Makes a Fast, High-Converting School or Business Website in India",
                cat_web,
                "web-development",
                "https://kdrsoftwares.in/og-web-development.png",
                "Practical standards for schools and growing businesses in India: mobile speed, technical SEO, direct WhatsApp enquiries, SSL security, and ongoing maintenance.",
                "<h2>Why Slow Template Websites Cost Genuine Enquiries</h2><p>Most visitors in Indore, Bhopal, and across India open school and service websites on mid-range smartphones over mobile data. Heavy page builders stall above 5 seconds, costing real admissions and business enquiries.</p><h3>Essential Engineering Pillars We Build Into Every Site</h3><ul><li>Mobile-First Core Web Vitals and fast 4G loading.</li><li>Technical SEO, local Indore/MP Schema.org markup, and clean heading hierarchy.</li><li>Direct WhatsApp desk links and spam-protected lead capture forms.</li></ul>",
                now,
            ),
        ]
        for slug, title, cat, rel_slug, og, excerpt, body, pub_at in articles_seed:
            BlogArticle.objects.get_or_create(
                slug=slug,
                defaults={
                    "title": title,
                    "category": cat,
                    "related_product_slug": rel_slug,
                    "og_image_url": og,
                    "excerpt": excerpt,
                    "draft_html": body,
                    "published_html": body,
                    "status": "published",
                    "published_at": pub_at,
                },
            )

        self.stdout.write(
            self.style.SUCCESS("CMS default collections verified/seeded cleanly.")
        )
