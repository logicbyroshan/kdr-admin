"""
Idempotent CMS defaults seeder matching KDR Softwares' verified approved content.
Preserves any already customized CMS rows.
"""

from django.core.management.base import BaseCommand
from django.utils import timezone
from apps.core.models import SiteSettings, Statistic, TrustedClient
from apps.faqs.models import FAQ
from apps.portfolio.models import PortfolioProject
from apps.pricing.models import PricingPlan
from apps.products.models import Product, ProductFeature
from apps.services.models import Service, ServiceBenefit
from apps.tools.models import Tool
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
    help = "Seed baseline CMS sections, navigation, SEO configurations, media index, conversion widgets, catalog items, and articles."

    def handle(self, *args, **options):
        now = timezone.now()

        # 0. SiteSettings singleton defaults
        SiteSettings.objects.get_or_create(
            pk=1,
            defaults={
                "company_name": "KDR Softwares",
                "tagline": "Practical Software Products & Custom Technology Solutions",
                "hero_headline": "We turn complex operations into powerful digital solutions.",
                "hero_subheadline": "From innovative software products like CardFlow to custom-built enterprise systems, we help businesses simplify operations, eliminate bottlenecks and scale with confidence.",
                "hero_video_url": "/hero-bg.mp4",
                "footer_description": "KDR Softwares develops practical software products and custom technology solutions that help businesses simplify complex operations, improve productivity and scale with confidence.",
                "general_email": "contact@kdrsoftwares.in",
                "support_email": "support@kdrsoftwares.in",
                "location_text": "Navlakha, Indore, Madhya Pradesh, India",
                "map_embed_url": "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d14723.364964673898!2d75.8711467!3d22.6974786!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3962fd27dbbc1c79%3A0xe5f9be8f9b98ff30!2sNavlakha%2C%20Indore%2C%20Madhya%20Pradesh!5e0!3m2!1sen!2sin!4v1700000000000!5m2!1sen!2sin",
                "social_linkedin": "https://linkedin.com/company/kdrsoftwares",
                "social_twitter": "https://x.com/kdrsoftwares",
                "social_github": "https://github.com/kdrsoftwares",
                "social_youtube": "https://youtube.com/@kdrsoftwares",
                "meta_title": "KDR Softwares — Software Products & Custom Technology Solutions",
                "meta_description": "KDR Softwares builds practical software products like CardFlow and provides high-performance custom software, web, mobile, and AI solutions.",
            },
        )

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
            (
                "logo-corelmate",
                "CorelMate Brand Logo",
                "/logos/corelmate.png",
                "image",
                "image/png",
                512,
                512,
                0,
                "CorelMate CorelDRAW Automation Suite logo",
            ),
            (
                "logo-pdfsmate",
                "PDFsMate Brand Logo",
                "/logos/pdfsmate.png",
                "image",
                "image/png",
                512,
                512,
                0,
                "PDFsMate Offline PDF Utility logo",
            ),
            (
                "logo-taskmate",
                "TaskMate Brand Logo",
                "/logos/taskmate.png",
                "image",
                "image/png",
                512,
                512,
                0,
                "TaskMate Order Workflow Tracker logo",
            ),
            (
                "logo-foldermate",
                "FolderMate Brand Logo",
                "/logos/foldermate.png",
                "image",
                "image/png",
                512,
                512,
                0,
                "FolderMate File Organizer logo",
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
                "tools",
                "Productivity Tools Suite",
                6,
                True,
                {
                    "badge": "Utility & Productivity Suite",
                    "heading": "Focused desktop tools built for high-volume workflows.",
                    "description": "CorelMate, PDFsMate, TaskMate, and FolderMate eliminate manual bottlenecks on Windows and the web.",
                },
            ),
            (
                "statistics",
                "Impact Statistics",
                7,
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
                8,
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
                9,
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
                10,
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
                11,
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
                12,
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

        # 3. Protected System Routes in Pages Module (with starter editable sections)
        system_pages = [
            (
                "home",
                "Homepage",
                "Primary landing page for KDR Softwares",
                [
                    {"heading": "Hero & Value Proposition", "body": "Software Built for Real Operations — CardFlow, VidyaFlow, PrintFlow, EazeFlow, and custom technology engineering.", "cta_label": "Explore Products", "cta_url": "/products"},
                    {"heading": "Engineering Capabilities", "body": "Focused desktop tools, cloud portals, and end-to-end digital workflows built in Indore.", "cta_label": "Request Demo", "cta_url": "/#contact"},
                ],
            ),
            (
                "about",
                "About Us",
                "KDR Softwares story, leadership, and Madhya Pradesh presence",
                [
                    {"heading": "Our Engineering Philosophy", "body": "We build fast, practical software systems engineered around real commercial print bureaus, school offices, and regional businesses."},
                    {"heading": "Presence Across Madhya Pradesh", "body": "Serving clients from Navlakha Indore HQ, Gandhinagar Bhopal, and our Jhilela Industrial Park facility near Ashta."},
                ],
            ),
            (
                "careers",
                "Careers",
                "Engineering and outreach opportunities at KDR Softwares",
                [
                    {"heading": "Work With KDR Softwares", "body": "Join our engineering, operations, and regional partner outreach teams building high-impact products across India.", "cta_label": "Send Profile", "cta_url": "/#contact"},
                ],
            ),
            (
                "products",
                "Products Hub",
                "Software suite showcase covering CardFlow, VidyaFlow, PrintFlow, EazeFlow",
                [
                    {"heading": "Flagship Software Platforms", "body": "Dedicated platforms for commercial ID card production workflows, K-12 campus administration, print imposition, and offline desktop utilities."},
                ],
            ),
            (
                "services",
                "Services Hub",
                "Websites, custom software engineering, automation & maintenance",
                [
                    {"heading": "Full-Stack Engineering Services", "body": "High-speed websites, React Native Android & Electron Windows applications, custom PostgreSQL/Django software, and automation pipelines."},
                ],
            ),
            (
                "tools",
                "Tools Hub",
                "Offline & desktop productivity utilities: CorelMate, PDFsMate, TaskMate, FolderMate",
                [
                    {"heading": "Lifetime Desk Utilities", "body": "Lightweight one-time purchase Windows and CorelDRAW tools crafted for fast daily print and office operations."},
                ],
            ),
            (
                "portfolio",
                "Portfolio",
                "Selected production systems and software engineering deployments",
                [
                    {"heading": "Production Case Studies", "body": "Proven platforms managing 100,000+ identity card records, school ERP deployments, and high-volume office document automation."},
                ],
            ),
            (
                "blog",
                "Resources & Guides",
                "Implementation guides for agencies, schools, and growing businesses",
                [
                    {"heading": "Operational Playbooks", "body": "Step-by-step guides on CorelDRAW print workflows, school management digitization, fast business websites, and offline passport utilities."},
                ],
            ),
            (
                "privacy",
                "Privacy Policy",
                "Data protection and client confidentiality terms",
                [
                    {"heading": "Data Confidentiality", "body": "We respect client confidentiality across all enquiry forms, campus rosters, and offline document processing utilities."},
                ],
            ),
            (
                "terms",
                "Terms & Conditions",
                "Commercial licensing and milestone terms",
                [
                    {"heading": "Licensing & Service Terms", "body": "Software licenses and custom development milestones are governed by clear written deliverables and transparent support SLAs."},
                ],
            ),
            (
                "cookies",
                "Cookie Policy",
                "Essential browser storage and cookie practices",
                [
                    {"heading": "Essential Session Cookies", "body": "Only essential functional and security cookies are used to protect sessions and improve navigation speed."},
                ],
            ),
            (
                "refund-policy",
                "Refund Policy",
                "Software licensing and custom milestone refund policy",
                [
                    {"heading": "Refund & Cancellation Guidelines", "body": "Clear guidelines covering product onboarding fees, lifetime utility licenses, and custom milestone approvals."},
                ],
            ),
        ]
        for slug, title, summary, default_sections in system_pages:
            page_obj, _ = Page.objects.get_or_create(
                slug=slug,
                defaults={
                    "title": title,
                    "is_system_route": True,
                    "summary": summary,
                    "draft_sections": default_sections,
                    "published_sections": default_sections,
                    "status": "published",
                    "published_at": now,
                },
            )
            if not page_obj.draft_sections and not page_obj.published_sections:
                page_obj.draft_sections = default_sections
                page_obj.published_sections = default_sections
                page_obj.save(update_fields=["draft_sections", "published_sections", "updated_at"])

        # 4. Navigation Items
        header_nav = [
            ("header", "Home", "/", "Home page", 1),
            ("header", "Products", "/products/", "Our software platforms", 2),
            ("header", "Services", "/services/", "Websites & custom software", 3),
            ("header", "Tools", "/tools/", "Utility & Productivity Software", 4),
            ("header", "About", "/about/", "Engineering philosophy", 5),
            ("header", "Guides", "/blog/", "Resources & operational playbooks", 6),
            ("header_products", "CardFlow", "/products/cardflow/", "ID Card Data & Print Workflow", 1),
            ("header_products", "VidyaFlow", "/products/vidyaflow/", "School Administration & Fee System", 2),
            ("header_products", "PrintFlow", "/products/printflow/", "ID Card Sheet & Batch Photo Studio", 3),
            ("header_products", "EazeFlow", "/products/eazeflow/", "300+ Offline Desk Utilities", 4),
            ("header_services", "Web Development", "/services/web-development/", "High-speed websites & web portals", 1),
            ("header_services", "App Development", "/services/app-development/", "Android & Windows desktop apps", 2),
            ("header_services", "Software Development", "/services/custom-software/", "Custom enterprise software", 3),
            ("header_services", "Business Automation", "/services/business-solutions/", "Document & workflow automation", 4),
            ("header_tools", "CorelMate", "/tools/corelmate/", "CorelDRAW automation & imposition", 1),
            ("header_tools", "PDFsMate", "/tools/pdfsmate/", "100% offline PDF merge & compression", 2),
            ("header_tools", "TaskMate", "/tools/taskmate/", "Daily order & print desk tracker", 3),
            ("header_tools", "FolderMate", "/tools/foldermate/", "Automated file & folder organizer", 4),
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
            ("footer_company", "About Us", "/about/", "", 1),
            ("footer_company", "Careers", "/careers/", "", 2),
            ("footer_company", "Portfolio", "/portfolio/", "", 3),
            ("footer_company", "Resources & Guides", "/blog/", "", 4),
            ("footer_company", "Privacy Policy", "/privacy/", "", 5),
            ("footer_company", "Terms & Conditions", "/terms/", "", 6),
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
            # Ensure newly introduced dropdown groups & Guides link exist idempotently
            for new_loc in ("header_services", "header_tools"):
                if not NavigationItem.objects.filter(location=new_loc).exists():
                    for loc, lbl, url, desc, order in header_nav:
                        if loc == new_loc:
                            NavigationItem.objects.create(
                                location=loc,
                                label=lbl,
                                url=url,
                                description=desc,
                                display_order=order,
                                is_visible=True,
                                is_published=True,
                            )
            if NavigationItem.objects.filter(location="header").exists() and not NavigationItem.objects.filter(
                location="header", url__in=["/blog/", "/blog"]
            ).exists():
                NavigationItem.objects.create(
                    location="header",
                    label="Guides",
                    url="/blog/",
                    description="Resources & operational playbooks",
                    display_order=6,
                    is_visible=True,
                    is_published=True,
                )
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
            (
                "/about",
                "About KDR Softwares",
                True,
                "About KDR Softwares — Engineering & Manufacturing Across Madhya Pradesh",
                "Learn about KDR Softwares, our founders, leadership, and teams across Indore, Bhopal, and Jhilela Industrial Park, Ashta.",
                "https://kdrsoftwares.in/og-image.png",
                "AboutPage",
            ),
            (
                "/careers",
                "Careers",
                True,
                "Careers at KDR Softwares — Indore, Bhopal & Ashta",
                "Explore software engineering, operations, and regional marketing roles at KDR Softwares in Madhya Pradesh.",
                "https://kdrsoftwares.in/og-image.png",
                "WebPage",
            ),
            (
                "/tools",
                "Tools Hub",
                True,
                "Productivity Tools — CorelMate, PDFsMate, TaskMate, FolderMate | KDR Softwares",
                "Explore lifetime offline Windows & CorelDRAW productivity tools built for print bureaus, offices, and schools.",
                "https://kdrsoftwares.in/og-image.png",
                "CollectionPage",
            ),
            (
                "/tools/corelmate",
                "CorelMate Tool",
                False,
                "CorelMate — CorelDRAW Automation & Sheet Imposition Suite | KDR Softwares",
                "High-speed CorelDRAW macro suite for multi-up layout imposition, vector barcodes, and CSV print merge.",
                "https://kdrsoftwares.in/og-image.png",
                "SoftwareApplication",
            ),
            (
                "/tools/pdfsmate",
                "PDFsMate Tool",
                False,
                "PDFsMate — 100% Offline PDF Merge, Split & Compression | KDR Softwares",
                "Compress, merge, split, watermark, and lock PDFs offline on Windows without cloud uploads.",
                "https://kdrsoftwares.in/og-image.png",
                "SoftwareApplication",
            ),
            (
                "/tools/taskmate",
                "TaskMate Tool",
                False,
                "TaskMate — Daily Print Order & Team Workflow Tracker | KDR Softwares",
                "Fast offline-capable task and customer print order tracker with 1-click WhatsApp updates.",
                "https://kdrsoftwares.in/og-image.png",
                "SoftwareApplication",
            ),
            (
                "/tools/foldermate",
                "FolderMate Tool",
                False,
                "FolderMate — Automated File Sorting & Batch Renamer | KDR Softwares",
                "Spreadsheet-driven class folder sorting, SHA-256 duplicate cleanup, and safe regex batch renaming.",
                "https://kdrsoftwares.in/og-image.png",
                "SoftwareApplication",
            ),
            (
                "/products/cardflow/plans/starter",
                "CardFlow Starter Plan",
                False,
                "CardFlow Starter Plan — ₹1,499/mo | KDR Softwares",
                "Full CardFlow ID card automation software with shared domain, Android app, and 15 live users.",
                "https://kdrsoftwares.in/og-cardflow.png",
                "Product",
            ),
            (
                "/products/cardflow/plans/growth",
                "CardFlow Professional Plan",
                False,
                "CardFlow Professional Plan — ₹1,999/mo | KDR Softwares",
                "CardFlow Professional with custom domain, custom Android app, PrintFlow & CorelMate support, and 40 live users.",
                "https://kdrsoftwares.in/og-cardflow.png",
                "Product",
            ),
            (
                "/products/cardflow/plans/pro",
                "CardFlow Business Plan",
                False,
                "CardFlow Business Plan — ₹2,999/mo | KDR Softwares",
                "CardFlow Business with custom admin panel, handwritten form OCR, offline desktop app, and 75 live users.",
                "https://kdrsoftwares.in/og-cardflow.png",
                "Product",
            ),
            (
                "/portfolio",
                "Portfolio",
                True,
                "Portfolio & Production Case Studies | KDR Softwares",
                "Real-world ID card, school ERP, and document utility deployments delivered by KDR Softwares.",
                "https://kdrsoftwares.in/og-image.png",
                "CollectionPage",
            ),
            (
                "/privacy",
                "Privacy Policy",
                True,
                "Privacy Policy | KDR Softwares",
                "Client data protection and privacy practices at KDR Softwares.",
                "https://kdrsoftwares.in/og-image.png",
                "WebPage",
            ),
            (
                "/terms",
                "Terms & Conditions",
                True,
                "Terms & Conditions | KDR Softwares",
                "Commercial licensing, milestone delivery, and usage terms for KDR Softwares.",
                "https://kdrsoftwares.in/og-image.png",
                "WebPage",
            ),
            (
                "/cookies",
                "Cookie Policy",
                True,
                "Cookie Policy | KDR Softwares",
                "How KDR Softwares uses essential session storage and analytics cookies.",
                "https://kdrsoftwares.in/og-image.png",
                "WebPage",
            ),
            (
                "/refund-policy",
                "Refund Policy",
                True,
                "Refund & Cancellation Policy | KDR Softwares",
                "Refund and milestone cancellation terms for software products and engineering services.",
                "https://kdrsoftwares.in/og-image.png",
                "WebPage",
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
        cat_biz, _ = BlogCategory.objects.get_or_create(
            slug="business-software", defaults={"name": "Business Software"}
        )

        articles_seed = [
            (
                "id-card-agencies-eliminate-spreadsheet-photo-errors",
                "How ID Card Printing Agencies Eliminate Spreadsheet & Photo Errors During Peak School Season",
                cat_ops,
                "cardflow",
                "https://kdrsoftwares.in/og-cardflow.png",
                "6 min read",
                "CardFlow, ID card printing workflow, school data import, bulk photo matching",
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
                "5 min read",
                "VidyaFlow, school management software Indore Bhopal, fee receipt SMS software",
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
                "5 min read",
                "CorelDRAW bulk ID card printing, PrintFlow, PVC sheet imposition",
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
                "5 min read",
                "school website development India, business website Indore, fast React web development",
                "Practical standards for schools and growing businesses in India: mobile speed, technical SEO, direct WhatsApp enquiries, SSL security, and ongoing maintenance.",
                "<h2>Why Slow Template Websites Cost Genuine Enquiries</h2><p>Most visitors in Indore, Bhopal, and across India open school and service websites on mid-range smartphones over mobile data. Heavy page builders stall above 5 seconds, costing real admissions and business enquiries.</p><h3>Essential Engineering Pillars We Build Into Every Site</h3><ul><li>Mobile-First Core Web Vitals and fast 4G loading.</li><li>Technical SEO, local Indore/MP Schema.org markup, and clean heading hierarchy.</li><li>Direct WhatsApp desk links and spam-protected lead capture forms.</li></ul>",
                now,
            ),
            (
                "eazeflow-offline-passport-kb-compression-guide",
                "Offline Passport Cropping & KB Compression Guide",
                cat_biz,
                "eazeflow",
                "https://kdrsoftwares.in/og-eazeflow.png",
                "4 min read",
                "EazeFlow guide, 35x45mm passport photo cropper offline, compress image under 50kb, CSC centre software utilities India, offline PDF binder and Excel cleaner",
                "Learn how printing shops, CSC centres, and office teams use EazeFlow offline utilities to format 35x45mm passport photos, compress images under 20KB/50KB, bind multi-scan PDFs, and clean messy spreadsheets.",
                "<h2>Why Public Online Tool Sites Slow Down Shops & Leak Sensitive Documents</h2><p>Every day, print shops, CSC centres, and school admission desks prepare hundreds of candidate Aadhaar cards, caste certificates, mark sheets, and passport photos for online examination portals.</p><p>Uploading citizen identity documents to free ad-filled websites creates privacy exposure, slow upload queues during poor broadband hours, and blurry compression artifacts.</p><ul><li>Exam portals enforce strict thresholds (&lt;20KB signatures, &lt;50KB portraits, &lt;200KB A4 dossiers).</li><li>Operators lose minutes bouncing across 5 different browser tabs for cropping, resizing, and PDF merging.</li><li>Hindi regional typing often breaks when copying KrutiDev strings into Unicode government forms.</li></ul><h2>Running All 10 Utility Studios Offline Inside One Workspace</h2><p>EazeFlow consolidates image framing, exact-KB compression, PDF binding, KrutiDev ⇄ Unicode Mangal conversion, and Excel whitespace hygiene inside both browser tabs and an offline Windows desktop engine.</p><ul><li>Photo &amp; Sign Studio: Align faces to 35×45mm proportions and export 8-up 4×6 print sheets cleanly.</li><li>Exact-KB Compressor: Dial target KB limits accurately without blurring signatures or faces.</li><li>Office &amp; Data Studio: Clean trailing spaces, standardize phone numbers, and deduplicate school CSV files.</li></ul>",
                now,
            ),
        ]
        for slug, title, cat, rel_slug, og, rtime, kw, excerpt, body, pub_at in articles_seed:
            BlogArticle.objects.get_or_create(
                slug=slug,
                defaults={
                    "title": title,
                    "category": cat,
                    "related_product_slug": rel_slug,
                    "og_image_url": og,
                    "read_time": rtime,
                    "keywords": kw,
                    "seo_title": f"{title} | KDR Softwares",
                    "seo_description": excerpt,
                    "excerpt": excerpt,
                    "draft_html": body,
                    "published_html": body,
                    "status": "published",
                    "published_at": pub_at,
                },
            )

        # 8. Core Software Products (4) & ProductFeatures
        products_seed = [
            {
                "name": "CardFlow",
                "slug": "cardflow",
                "tagline": "ID-Card Data Management & Production Workflow Platform",
                "short_description": "An end-to-end data intake, verification, and production workflow engine purpose-built for commercial ID-card printing agencies.",
                "full_description": "CardFlow is an ID-card data management and production workflow platform designed specifically for commercial ID-card printing agencies. It eliminates data bottlenecks by handling multi-institution client rosters, Excel and Word spreadsheets, embedded photo extraction, automated facial and filename photograph matching, duplicate detection, and staff approval hierarchies.\n\nImportant note: CardFlow manages data and production workflows. Printing agencies use CorelDRAW or their preferred external software for physical card layout design and printing. CardFlow and PrintFlow are actively progressing along an integrated roadmap toward direct print-ready card generation and intelligent template mapping.",
                "status": "active",
                "product_url": "/products/cardflow",
                "accent_color": "#2563EB",
                "is_featured": True,
                "display_order": 1,
                "features": [
                    ("Multiple Institution Management", "Maintain distinct isolated workspaces, data rules, and staff permissions for schools, colleges, and corporations.", "Layers", False, 1),
                    ("Dynamic Tables & Custom Fields", "Create custom data schemas per institution with configurable field types, validations, and auto-computed attributes.", "Database", False, 2),
                    ("Excel & Word Data Imports", "Robust data intake pipeline supporting raw Excel sheets and formatted Word document rosters without manual retyping.", "FileSpreadsheet", False, 3),
                    ("Embedded Photo Extraction", "Automatically detect, crop, and extract embedded student and staff photographs from Word documents and PDFs.", "ScanFace", False, 4),
                    ("Bulk Photograph Matching", "Match thousands of unorganized photo files to student records using smart roll number, admission number, and name algorithms.", "FolderSync", False, 5),
                    ("Student & Employee Records Management", "Centralized, searchable record repository with full lifecycle tracking from raw draft to approved print run.", "Users", False, 6),
                    ("Automated Duplicate Detection", "Identify duplicate roll numbers, repetitive admissions, and mismatched names before costly print runs occur.", "ShieldAlert", False, 7),
                    ("Data Verification & Approval Workflows", "Multi-stage verification portal where institutions can review, correct, and officially approve records online.", "FileCheck", False, 8),
                    ("Staff Roles & Permissions", "Granular operator, verifier, and agency administrator access controls for secure data handling.", "KeyRound", False, 9),
                    ("Reprint & Revision Management", "Effortlessly track replacement requests, lost cards, and data revisions with clear historical audits.", "RotateCcw", False, 10),
                    ("Multi-Format Production Exports", "Generate production packages formatted for CorelDRAW, Excel spreadsheets, Word summaries, and organized ZIP photo archives.", "Download", False, 11),
                    ("Android Companion Application", "Field-ready mobile application for on-campus verification, photo capture, and instantaneous record lookup.", "Smartphone", False, 12),
                    ("Intelligent PDF Design Interpretation", "Roadmap capability: Automatic extraction and layout mapping from existing client PDF templates directly into print workflows.", "Wand2", True, 13),
                    ("PrintFlow Integrated Card Generation", "Roadmap capability: Native automated rendering of print-ready card layouts directly inside the workflow pipeline.", "Printer", True, 14),
                ],
            },
            {
                "name": "VidyaFlow",
                "slug": "vidyaflow",
                "tagline": "Smart School Management & Campus Administration System",
                "short_description": "A unified, modern school management system designed to streamline admissions, attendance, fees, grading, and parent communications.",
                "full_description": "VidyaFlow is an intelligent, modern school management system designed for K-12 schools, colleges, and educational institutions. It unifies everyday school administration into a single intuitive platform—automating student and staff records, RFID/biometric attendance tracking, multi-tier fee structures and receipts, timetable management, examination report cards, and real-time parent-school communication notifications.",
                "status": "active",
                "product_url": "/products/vidyaflow",
                "accent_color": "#0D9488",
                "is_featured": True,
                "display_order": 2,
                "features": [
                    ("Student & Staff Roster Management", "Unified admissions, identity records, staff assignments, and multi-branch roll generation.", "GraduationCap", False, 1),
                    ("Automated Attendance & SMS Alerts", "Daily attendance tracking with automated SMS and app alerts sent directly to parents.", "CalendarCheck2", False, 2),
                    ("Dynamic Fee Collection & Receipts", "Configurable fee categories, installment tracking, penalty rules, and instant printable/SMS receipts.", "Receipt", False, 3),
                    ("Examinations, Marks & Report Cards", "Customizable grading rubrics, term marks entry, and automated board-standard printable report cards.", "FileSpreadsheet", False, 4),
                    ("Timetable & Classroom Allocation", "Conflict-free scheduling for teachers, classrooms, and subject periods.", "Clock", False, 5),
                    ("Parent Communication Portal", "Instant announcements, event notices, homework assignments, and emergency broadcasts.", "Bell", False, 6),
                ],
            },
            {
                "name": "PrintFlow",
                "slug": "printflow",
                "tagline": "ID Card Generation & Batch Photo Studio",
                "short_description": "Generate A4/A3 ID card sheets from CardFlow, CorelMate, PDF or image templates—plus extract, crop, and edit batch portraits from ZIP, folder, Excel or Word.",
                "full_description": "PrintFlow combines automated ID card sheet generation with a dedicated Batch Photo Studio. Connect validated CardFlow or spreadsheet rosters, map fields onto CorelMate, editable PDF, or image templates set to A4/A3—and extract, crop, retouch, and export batch photos from ZIP archives, local folders, Excel sheets, or Word files.",
                "status": "active",
                "product_url": "/products/printflow",
                "accent_color": "#0062E3",
                "is_featured": True,
                "display_order": 3,
                "features": [
                    ("CardFlow & Spreadsheet Data Sync", "Connect validated student or staff rosters from CardFlow or clean spreadsheets directly into templates.", "GitMerge", False, 1),
                    ("CorelMate, PDF & Image Templates", "Map fields onto CorelMate layouts, editable PDFs, or image masters and set output to A4 or A3.", "Layout", False, 2),
                    ("ZIP, Folder, Excel & Word Photo Extraction", "Pull embedded student portraits directly from ZIP archives, folders, Excel sheets, or Word files.", "FolderSync", False, 3),
                    ("Smart Cropping, Editing & ZIP Export", "Auto-crop and retouch portraits in batch, then export to a destination folder or downloadable ZIP.", "Download", False, 4),
                ],
            },
            {
                "name": "EazeFlow",
                "slug": "eazeflow",
                "tagline": "300+ Offline Desk & File Automation Utilities",
                "short_description": "Offline Windows desktop suite offering 300+ utilities to clean spreadsheets, convert PDFs, crop images, extract OCR text, and normalize daily files.",
                "full_description": "EazeFlow is a collection of 300+ offline productivity, spreadsheet, PDF, and image utilities organized into 10 focused workspaces. Built for teams processing raw Excel dumps and batch documents daily—with zero cloud uploads.",
                "status": "active",
                "product_url": "/products/eazeflow",
                "accent_color": "#7C3AED",
                "is_featured": True,
                "display_order": 4,
                "features": [
                    ("300+ Practical Desk Utilities", "Spreadsheet cleanup, PDF splitting/compression, portrait tools, typing helpers, and OCR across 10 workspaces.", "Sparkles", False, 1),
                    ("Spreadsheet Deduplication & Normalization", "Strip invalid characters, standardize phone numbers, fix casing, and remove duplicates locally.", "FileSpreadsheet", False, 2),
                    ("Batch PDF, Word & Photo Tools", "Normalize, rename, crop, and convert documents and portrait folders offline in seconds.", "FileText", False, 3),
                ],
            },
        ]
        product_objs = {}
        for pdata in products_seed:
            feats = pdata.pop("features")
            prod, _ = Product.objects.get_or_create(
                slug=pdata["slug"],
                defaults={**pdata, "is_published": True},
            )
            product_objs[prod.slug] = prod
            for ftitle, fdesc, ficon, froad, forder in feats:
                ProductFeature.objects.get_or_create(
                    product=prod,
                    title=ftitle,
                    defaults={
                        "description": fdesc,
                        "icon_name": ficon,
                        "is_roadmap": froad,
                        "display_order": forder,
                    },
                )

        # 9. Core Engineering Services (4) & ServiceBenefits
        services_seed = [
            {
                "name": "Web Development",
                "slug": "web-development",
                "short_description": "High-speed business websites, institutional web portals, and browser dashboards engineered in React and TypeScript.",
                "full_description": "We engineer fast, responsive websites and web applications combining clean UI clarity with dependable backend APIs across React, TypeScript, and Django.",
                "icon_name": "Globe",
                "display_order": 1,
                "benefits": [
                    ("Custom Websites & Portals", "Consistent layout precision across desktop and mobile browsers.", 1),
                    ("Clean Modern Architecture", "Built with React, TypeScript, Tailwind CSS, and REST APIs.", 2),
                    ("Fast Load & CMS Control", "Sub-second page transitions with direct admin content updates.", 3),
                ],
            },
            {
                "name": "App Development",
                "slug": "app-development",
                "short_description": "Offline-ready Android mobile applications and native Windows desktop software synced with cloud databases.",
                "full_description": "We build field-ready React Native Android apps and Electron Windows desktop applications with local caching, camera/printer I/O, and cloud sync.",
                "icon_name": "Smartphone",
                "display_order": 2,
                "benefits": [
                    ("Android & Desktop Parity", "Connected mobile and Windows tools synchronized with one backend.", 1),
                    ("Offline-First Resiliency", "Local SQLite queueing so fieldwork continues smoothly without signal.", 2),
                    ("Hardware & Camera Access", "Direct integration with cameras, barcode scanners, and presses.", 3),
                ],
            },
            {
                "name": "Software Development",
                "slug": "custom-software",
                "short_description": "Custom desktop and web software engineered around your exact internal operations with 100% client source ownership.",
                "full_description": "Replace fragile spreadsheets and per-seat SaaS lock-in with bespoke Python, Django REST, PostgreSQL, and React software built around your operations.",
                "icon_name": "Code2",
                "display_order": 3,
                "benefits": [
                    ("Tailored Operational Fit", "Built around the way your team manages records, billing, approvals, and reporting.", 1),
                    ("Reliable Relational Foundations", "Powered by Python, Django REST Framework, PostgreSQL, and role-based permissions.", 2),
                    ("100% Client Ownership", "Maintain direct control of your software without per-user fees.", 3),
                ],
            },
            {
                "name": "Business Automation",
                "slug": "business-solutions",
                "short_description": "Automated spreadsheet/PDF extraction, duplicate verification, photo processing, and API/WhatsApp workflow synchronization.",
                "full_description": "Eliminate manual copy-paste tasks with deterministic Python extraction pipelines, duplicate validation, and seamless system integrations.",
                "icon_name": "Workflow",
                "display_order": 4,
                "benefits": [
                    ("Bulk File & Data Extraction", "Cleanly process messy Excel, Word, PDF, and portrait batches.", 1),
                    ("Automated Validation & Exports", "Connect messy inputs cleanly to print workflows, ERPs, and WhatsApp alerts.", 2),
                    ("Measurable Time Savings", "Engineered around repeatable daily operational speed and accuracy.", 3),
                ],
            },
        ]
        for sdata in services_seed:
            bens = sdata.pop("benefits")
            svc, _ = Service.objects.get_or_create(
                slug=sdata["slug"],
                defaults={**sdata, "is_active": True},
            )
            for btitle, bdesc, border in bens:
                ServiceBenefit.objects.get_or_create(
                    service=svc,
                    title=btitle,
                    defaults={"description": bdesc, "display_order": border},
                )

        # 10. Productivity Tools (4)
        tools_seed = [
            {
                "slug": "corelmate",
                "name": "CorelMate",
                "role": "CorelDRAW Automation & Imposition",
                "tagline": "High-speed CorelDRAW macro suite for layout imposition, barcodes, and print pre-flight.",
                "badge": "Pre-Press Automation",
                "status": "Popular",
                "accent_color": "#65C912",
                "logo_url": "/logos/corelmate.png",
                "starting_price": "₹499",
                "platform": "CorelDRAW X7 to 2024 (Windows)",
                "audience": "Print Bureaus, Graphic Designers & Card Printers",
                "short_description": "Pre-press imposition and barcode macros for CorelDRAW.",
                "long_description": "CorelMate automates CorelDRAW pre-press imposition: batch calculate sheet layouts, gutters, alignment marks, and variable barcode coordinates in seconds—100% offline.",
                "license_name": "CorelMate Lifetime License",
                "license_price": 499,
                "license_price_display": "₹499",
                "license_billing_period": "Lifetime",
                "license_tagline": "One-time single purchase covering every imposition macro, barcode generator, and CSV variable merge tool with zero renewals.",
                "license_features": [
                    "Full 4-up, 8-up, 10-up & custom grid imposition presets",
                    "Custom sheet sizes (12×18\", A3, A4) with micrometer gutter & bleed control",
                    "High-resolution native vector Code128 barcode & QR generation",
                    "Batch CSV/Excel variable text & student photo coordinate binding",
                    "Automated CMYK pre-flight & font check before press export",
                    "CorelDRAW X7 through 2024 support with direct WhatsApp desk help",
                ],
                "stats": [
                    {"value": "10 Times", "label": "Faster Sheet Prep", "description": "Replaces manual copy-paste alignment across 12×18\" and A4 trays."},
                    {"value": "100% Native", "label": "Vector Output", "description": "Generates editable CorelDRAW objects, crosshairs, and sharp barcodes."},
                    {"value": "₹499", "label": "Lifetime License", "description": "Single one-time payment with offline activation and zero subscriptions."},
                ],
                "workflow_headline": "From raw card artwork to print-ready master sheets in three steps.",
                "workflow_subheadline": "Run heavy multi-up imposition, barcodes, and crop marks natively inside CorelDRAW without sluggish manual copying.",
                "workflow_steps": [
                    {"stepNumber": "01", "title": "Define Card Size & Tray Preset", "subtitle": "Choose 12×18\", A4, A3, or custom dimensions.", "detail": "Pick your target PVC tray or duplex paper size once. Enter exact card dimensions, cutting bleed (e.g., 2.0 mm), and vertical/horizontal spacing gutters.", "outcome": "Eliminates tray misalignment and wasted lamination sheets."},
                    {"stepNumber": "02", "title": "Bind CSV Rosters, Photos & Barcodes", "subtitle": "Map Excel columns straight into your template.", "detail": "Point CorelMate to your school or corporate CSV list. It binds student names, IDs, portrait links, and vector Code128/QR barcodes directly into placeholder slots.", "outcome": "Zero manual retyping across batches of 500+ identity cards."},
                    {"stepNumber": "03", "title": "Auto-Impose Sheets & Run Pre-Flight", "subtitle": "Generate numbered sheets with corner cut marks.", "detail": "Click Execute to generate balanced print sheets with hairline corner crosshairs, duplex mirror flip options, and CMYK/missing-font verification.", "outcome": "Print-ready PDF/X-1a and CDR masters generated in seconds."},
                ],
                "key_highlights": [
                    "10x faster than manual copy-paste grid alignment",
                    "Zero quality degradation—native CorelDRAW vector objects",
                    "Runs 100% offline without internet connection",
                    "Compatible with CorelDRAW X7 up to the latest 2024 release",
                ],
                "features": [
                    {"title": "Precision Sheet Imposition", "description": "Auto-calculate 4-up, 8-up, 10-up, or custom grid matrices with micrometer-accurate cutting gutters and bleed margins."},
                    {"title": "Dynamic Barcodes & QR Codes", "description": "Generate high-res vector barcodes directly on selected shapes from spreadsheet columns without third-party plugins."},
                    {"title": "Variable Data Binding", "description": "Connect CSV lists to text labels and image placeholder boxes for batch card rendering in minutes."},
                    {"title": "One-Click Print Pre-Flight", "description": "Verify CMYK ink coverage, detect missing fonts, and export print-ready PDF/X-1a files instantly."},
                ],
                "system_requirements": [
                    "Windows 10 or Windows 11 (64-bit)",
                    "CorelDRAW X7, X8, 2017, 2018, 2019, 2020, 2021, 2022, 2023, or 2024",
                    "Minimum 4 GB RAM (8 GB recommended for multi-page documents)",
                    "100 MB available storage space",
                ],
                "faqs": [
                    {"question": "Which versions of CorelDRAW are supported by CorelMate?", "answer": "CorelMate supports all 64-bit Windows releases of CorelDRAW from version X7 up to the latest CorelDRAW 2024 release."},
                    {"question": "Does CorelMate require an active internet connection to run?", "answer": "No. CorelMate operates 100% locally on your PC. An internet connection is only needed once for initial 10-second license activation."},
                    {"question": "Can I generate customized sheet layouts for non-standard paper sizes?", "answer": "Yes. While it includes standard 12×18 inch, A4, and A3 PVC tray presets, you can enter any custom sheet dimension, row count, column count, and gutter width."},
                ],
                "display_order": 1,
            },
            {
                "slug": "pdfsmate",
                "name": "PDFsMate",
                "role": "Local PDF Utility & Compression Suite",
                "tagline": "High-speed, 100% offline PDF toolkit to merge, split, compress, and organize bulk documents.",
                "badge": "Document Utility",
                "status": "Popular",
                "accent_color": "#7C3AED",
                "logo_url": "/logos/pdfsmate.png",
                "starting_price": "₹199",
                "platform": "Windows Desktop (Offline)",
                "audience": "Schools, Print Shops, Offices & Freelancers",
                "short_description": "100% offline PDF merge, split, and compression utility.",
                "long_description": "PDFsMate handles everyday PDF tasks locally on your PC without cloud uploads. Fast, lightweight, and engineered to compress, merge, and split contracts or school rosters safely.",
                "license_name": "PDFsMate Lifetime License",
                "license_price": 199,
                "license_price_display": "₹199",
                "license_billing_period": "Lifetime",
                "license_tagline": "One-time purchase unlocking offline compression, bulk merge/split, encryption, watermarks, and image extraction.",
                "license_features": [
                    "High-speed local PDF merger & intelligent page-range splitter",
                    "Text-preserving compression (up to 80% size reduction for portals)",
                    "Visual drag-and-drop page organizer, rotation & blank page cleanup",
                    "Batch approval seal stamping, custom watermarks & PDF password protection",
                    "Zero server uploads — all sensitive contracts stay inside local RAM",
                    "Direct Windows executable with instant activation & Indore support",
                ],
                "stats": [
                    {"value": "Up to 80%", "label": "File Size Reduction", "description": "Shrinks heavy multi-MB scans down to government portal limits with crisp text."},
                    {"value": "< 3 Seconds", "label": "100+ PDF Merge", "description": "Assembles multi-page dossiers and school records instantaneously in local RAM."},
                    {"value": "₹199", "label": "Lifetime License", "description": "Pay once and process confidential office documents offline forever."},
                ],
                "workflow_headline": "Process confidential PDFs offline without upload caps or browser wait times.",
                "workflow_subheadline": "Replace slow web converters with a fast local Windows desk built for high-volume document counters.",
                "workflow_steps": [
                    {"stepNumber": "01", "title": "Drop Mixed Scans & PDFs Into Queue", "subtitle": "Load bulk folders or individual documents.", "detail": "Drag Aadhaar cards, marksheets, multi-page invoices, or folders of loose images directly into PDFsMate. Reorder thumbnails or fix rotated scans visually.", "outcome": "Prepares clean multi-document intake in seconds without online uploads."},
                    {"stepNumber": "02", "title": "Compress, Split, or Stamp Locally", "subtitle": "Text-aware optimization preserves razor-sharp type.", "detail": "Choose portal-safe target sizes (e.g., under 200 KB), apply batch confidential watermarks, or burst a 200-page report into single-student records.", "outcome": "Up to 80% smaller files with readable stamps and crisp fonts."},
                    {"stepNumber": "03", "title": "Export Locked or Print-Ready PDFs", "subtitle": "Direct local save with optional encryption.", "detail": "Save merged dossiers straight to your target folder with optional password locking—your client paperwork never touches an external server.", "outcome": "100% private local compliance for legal, exam, and school records."},
                ],
                "key_highlights": [
                    "100% Offline—no sensitive files ever leave your computer",
                    "Compresses multi-megabyte PDFs down to email-friendly sizes",
                    "Ultra-fast: merges 100+ documents in under 3 seconds",
                    "No subscription lock-in—clean, one-time payment structure",
                ],
                "features": [
                    {"title": "Lossless PDF Compression", "description": "Smart downsampling reduces file sizes for government portals and email attachments while preserving sharp typography."},
                    {"title": "Instant Merge & Intelligent Split", "description": "Combine dozens of PDF files in desired sequence, or burst large files into single-page records based on bookmarks or page intervals."},
                    {"title": "Visual Page Organizer", "description": "Rotate upside-down scans, delete blank pages, and rearrange document sequence with intuitive visual thumbnails."},
                    {"title": "Security & Watermarking", "description": "Stamp company logos, approval seals, and confidential watermarks across thousands of pages in a single automated run."},
                ],
                "system_requirements": [
                    "Windows 10, Windows 11, or Windows 8.1",
                    "2 GB RAM (4 GB recommended for files exceeding 500 MB)",
                    "50 MB free disk space",
                    "No internet connection required",
                ],
                "faqs": [
                    {"question": "Are my PDF documents uploaded to any remote server?", "answer": "Never. PDFsMate executes all document transformations entirely on your local CPU. It requires zero cloud connectivity, ensuring 100% data confidentiality."},
                    {"question": "Does compression affect the readability of scanned text?", "answer": "No. PDFsMate uses intelligent vector preservation and text-aware compression, shrinking image backgrounds while preserving sharp raster text."},
                    {"question": "Can I remove passwords from PDF files I have access to?", "answer": "Yes. Once you supply the authorized password, PDFsMate can decrypt and output an unprotected copy for easy archiving and sharing."},
                ],
                "display_order": 2,
            },
            {
                "slug": "taskmate",
                "name": "TaskMate",
                "role": "Team & Order Workflow Tracker",
                "tagline": "Lightweight, distraction-free daily task and customer order tracking utility.",
                "badge": "Operations Utility",
                "status": "Available",
                "accent_color": "#0284C7",
                "logo_url": "/logos/taskmate.png",
                "starting_price": "₹199",
                "platform": "Web + Windows Desktop",
                "audience": "Small Teams, Print Houses, Studios & Service Agencies",
                "short_description": "Fast order workflow and deadline tracker for operational teams.",
                "long_description": "TaskMate replaces messy WhatsApp notes and heavy software with an instant, local task tracker designed specifically for print orders, school jobs, and operational deadlines.",
                "license_name": "TaskMate Lifetime License",
                "license_price": 199,
                "license_price_display": "₹199",
                "license_billing_period": "Lifetime",
                "license_tagline": "One-time purchase with Kanban production boards, delivery countdowns, 1-click WhatsApp updates, and daily Excel exports.",
                "license_features": [
                    "Instant offline SQLite task board that opens in milliseconds",
                    "Visual production pipeline: Intake, Proofing, Printing, QC & Dispatched",
                    "Deadline countdown timers highlighting urgent customer deliveries",
                    "1-click formatted WhatsApp status links when print jobs are ready",
                    "Daily backlog & completed order report export to Excel and PDF",
                    "Simple keyboard shortcuts ([Ctrl+N]) with lifetime single license",
                ],
                "stats": [
                    {"value": "2 Minutes", "label": "Team Onboarding", "description": "Any desk operator can log and track customer jobs with zero training."},
                    {"value": "1-Click", "label": "WhatsApp Updates", "description": "Send pre-formatted ready-for-pickup notices straight from the job card."},
                    {"value": "₹199", "label": "Lifetime License", "description": "No per-seat monthly cloud SaaS fees—own your desk tracker outright."},
                ],
                "workflow_headline": "Track every job from counter intake to final dispatch without bulky cloud tools.",
                "workflow_subheadline": "Built specifically for fast-moving print desks, photo labs, and local service teams.",
                "workflow_steps": [
                    {"stepNumber": "01", "title": "Log Customer Job in 5 Seconds", "subtitle": "Hit Ctrl+N for rapid order capture.", "detail": "Record the client name, WhatsApp number, print quantity, assigned designer or machine, and promised delivery time directly into a clean board.", "outcome": "Replaces scattered paper slips and buried chat threads."},
                    {"stepNumber": "02", "title": "Move Across Live Desk Stages", "subtitle": "Intake → Artwork Proof → Press → Dispatch.", "detail": "Keep every operator aligned on what is waiting for client proof approval versus what is sitting on the cutting table, flagged by color-coded urgency.", "outcome": "Prevents missed deadlines and duplicate work across shifts."},
                    {"stepNumber": "03", "title": "Notify Clients & Export Day Reports", "subtitle": "One-click WhatsApp alerts and EOD sheets.", "detail": "Trigger a clean client notification message the moment QC finishes, and export an end-of-day Excel ledger of completed deliveries.", "outcome": "Clear daily accountability and faster customer collections."},
                ],
                "key_highlights": [
                    "Instant loading—no waiting for heavy cloud boards to render",
                    "One-click WhatsApp status updates for customers",
                    "Tracks job deadlines from order intake to delivery",
                    "Simple enough that any staff member can use it within 2 minutes",
                ],
                "features": [
                    {"title": "Visual Production Pipeline", "description": "Drag orders across customized stages: Intake, Artwork Approval, Printing, QC Check, and Dispatched."},
                    {"title": "Customer WhatsApp Alerts", "description": "Generate formatted WhatsApp messages with one click to notify clients when their print jobs or deliverables are ready."},
                    {"title": "Delivery Deadlines & Reminders", "description": "Color-coded countdown timers highlight urgent orders before delivery timelines are breached."},
                    {"title": "End-of-Day Production Reports", "description": "Export structured Excel summaries of completed jobs, pending backlog, and staff output with one click."},
                ],
                "system_requirements": [
                    "Windows 10 or 11 (Desktop app) or any modern web browser",
                    "1 GB RAM",
                    "Minimal 30 MB disk footprint",
                    "Works offline with optional cloud sync",
                ],
                "faqs": [
                    {"question": "How is TaskMate different from Jira, Trello, or ClickUp?", "answer": "TaskMate is purpose-engineered for fast-moving local operations (like print shops and service agencies). It eliminates complex configuration, loads in milliseconds, and includes built-in WhatsApp client notifications."},
                    {"question": "Can my staff use TaskMate on their phones as well as office PCs?", "answer": "Yes. TaskMate runs seamlessly as a responsive web app on smartphones as well as a dedicated offline-capable Windows desktop application."},
                ],
                "display_order": 3,
            },
            {
                "slug": "foldermate",
                "name": "FolderMate",
                "role": "Automated File & Folder Organizer",
                "tagline": "Intelligent file sorting, automatic folder hierarchies, and bulk regex file renaming.",
                "badge": "File Utility",
                "status": "New",
                "accent_color": "#F59E0B",
                "logo_url": "/logos/foldermate.png",
                "starting_price": "₹199",
                "platform": "Windows Desktop (Offline)",
                "audience": "Photographers, ID Card Agencies, Schools & Archival Desks",
                "short_description": "Automated file sorting, folder hierarchies, and batch renaming.",
                "long_description": "FolderMate organizes disorganized customer files, student portraits, and downloads. Features spreadsheet-driven folder creation, duplicate detection, and batch renaming in one click.",
                "license_name": "FolderMate Lifetime License",
                "license_price": 199,
                "license_price_display": "₹199",
                "license_billing_period": "Lifetime",
                "license_tagline": "One-time lifetime utility with spreadsheet-mapped sorting, regex bulk renaming, SHA-256 duplicate cleanup, and instant undo safety.",
                "license_features": [
                    "Spreadsheet-driven folder sorting (/Class 10/Section A/) straight from Excel",
                    "Batch regex filename cleaner, prefix/suffix rules & sequential numbering",
                    "Exact binary SHA-256 duplicate file finder to reclaim studio disk space",
                    "Real-time watch folders sorting incoming camera & scanner dumps automatically",
                    "Safe dry-run preview plus 1-click Undo journal restoring every move",
                    "Runs 100% locally in Windows with direct KDR engineering support",
                ],
                "stats": [
                    {"value": "10,000+ Files", "label": "Sorted Under 5s", "description": "Automates nested class, batch, or date directories without manual dragging."},
                    {"value": "SHA-256", "label": "Duplicate Detection", "description": "Identifies exact duplicate photos even when cameras save different filenames."},
                    {"value": "₹199", "label": "Lifetime License", "description": "One-time purchase with dry-run previews and complete undo rollback safety."},
                ],
                "workflow_headline": "Turn messy intake folders and camera dumps into structured archives safely.",
                "workflow_subheadline": "Preview every rename and folder rule upfront, execute in seconds, and undo any step with one click.",
                "workflow_steps": [
                    {"stepNumber": "01", "title": "Select Source Folder & Excel/Regex Rules", "subtitle": "Load chaotic downloads or a student roster sheet.", "detail": "Point FolderMate to any incoming folder of portraits, scans, or client files. Attach an Excel roster to map roll numbers directly to names and class folders.", "outcome": "Structured rules without writing fragile batch scripts."},
                    {"stepNumber": "02", "title": "Inspect Safe Dry-Run Preview", "subtitle": "See exact before/after paths before touching disk.", "detail": "Verify every renamed filename, deduplicated SHA-256 match, and destination folder path upfront—no surprise overwrites or broken image links.", "outcome": "100% confidence before modifying production archives."},
                    {"stepNumber": "03", "title": "Execute & Keep Full Undo History", "subtitle": "Instant batch sorting with reversible transaction log.", "detail": "Sort thousands of assets cleanly in seconds. Every rename and move is written to a local transaction journal so one click restores original filenames anytime.", "outcome": "Clean directories ready for CardFlow, PrintFlow, or client archiving."},
                ],
                "key_highlights": [
                    "Organizes 10,000+ files into structured subfolders in under 5 seconds",
                    "Spreadsheet-driven: match student photos to scholar numbers automatically",
                    "Safe by design: 100% reversible with full undo transaction log",
                    "Zero risk of file loss—always confirms with a dry-run preview",
                ],
                "features": [
                    {"title": "Spreadsheet-Driven Class Sorting", "description": "Feed an Excel roster into FolderMate to auto-create hierarchical folders (e.g., /Class 10/Section A/) and move matching student portraits into place."},
                    {"title": "Batch Regex Renaming", "description": "Replace underscores, trim unwanted spaces, capitalize casing, and attach sequence numbers across entire directories at once."},
                    {"title": "Duplicate File Detection", "description": "Locate duplicate files regardless of filename using exact cryptographic SHA-256 content hashing to free up gigabytes of disk space."},
                    {"title": "Real-Time Watch Folders", "description": "Designate incoming download or scanner folders that automatically sort newly created files into destination directories 24/7."},
                ],
                "system_requirements": [
                    "Windows 10, Windows 11, or Windows 8.1 (64-bit/32-bit)",
                    "2 GB RAM",
                    "40 MB free storage space",
                    "No internet connection required",
                ],
                "faqs": [
                    {"question": "What happens if I make a mistake while renaming thousands of files?", "answer": "FolderMate features a one-click Undo mechanism that records every rename or move operation in a reversible transaction journal, restoring your original filenames instantly."},
                    {"question": "Can FolderMate match student photos named with Roll Numbers to Student Names?", "answer": "Yes! By loading your Excel or CSV master list, FolderMate maps Roll Numbers to Student Names and renames or organizes the photo files accordingly."},
                    {"question": "Does FolderMate modify the actual contents of my images or documents?", "answer": "Never. FolderMate only alters file locations and names on the filesystem; the internal byte integrity of your photos, documents, and assets remains untouched."},
                ],
                "display_order": 4,
            },
        ]
        tool_objs = {}
        for tdata in tools_seed:
            tool, _ = Tool.objects.get_or_create(
                slug=tdata["slug"],
                defaults={**tdata, "is_published": True},
            )
            tool_objs[tool.slug] = tool

        # 11. Pricing Plans (12 product tiers + 4 tool lifetime licenses)
        pricing_seed = [
            # CardFlow
            ("product", "cardflow", None, "Starter", "₹1,499", "/ month (+ ₹4,999 setup)", "", "All Features (Full Automation Software)\nShared CardFlow Domain\nShared CardFlow Android App\n1x Speed (15 Live Users)", "Enquire for Starter", "/contact", False, 1),
            ("product", "cardflow", None, "Professional", "₹1,999", "/ month (+ ₹4,999 setup)", "", "All in Starter Included\nCustom Domain Website\nCustom Mobile App\nPrintFlow, CorelMate & TaskMate Compatible\n2x Speed (40 Live Users)", "Enquire for Professional", "/contact", True, 2),
            ("product", "cardflow", None, "Business", "₹2,999", "/ month (+ ₹4,999 setup)", "", "All in Professional Included\nCustom Admin Panel with Landing Page\nHandwritten Form OCR\nVidyaFlow Compatible\nOffline Desktop App\n3x Speed (75 Live Users)", "Enquire for Business", "/contact", False, 3),
            # VidyaFlow
            ("product", "vidyaflow", None, "Starter", "₹3,999", "per school / annual", "Essential office digitization replacing paper admission & fee registers.", "Student admissions & guardian directory\nDigital fee receipts & installment tracking\nDaily class attendance registers\nNotice circulars & student ID exports\nFast desktop browser & clerk workflow", "Enquire for Starter", "/contact", False, 4),
            ("product", "vidyaflow", None, "Professional", "₹6,999", "per school / annual", "Complete school administration with parent alerts, exams, and timetable controls.", "Everything in Starter + unlimited terms\nAutomated parent absence & fee SMS alerts\nCustom board-pattern exam marks & report cards\nTimetable & teacher conflict detection\nPending dues reminders & ledger reports", "Enquire for Professional", "/contact", True, 5),
            ("product", "vidyaflow", None, "Enterprise", "₹9,999", "per campus / annual", "Tailored deployment for large schools and multi-branch educational societies.", "Centralized multi-branch analytics dashboard\nGranular role permissions (Principal / Clerk / Faculty)\nLegacy register migration & data import\nCardFlow integration for campus ID cards\nDedicated onboarding, training & SLA support", "Enquire for Enterprise", "/contact", False, 6),
            # PrintFlow
            ("product", "printflow", None, "Silver", "₹49", "starter plan", "Fast record-to-template mapping and clean single-card proof previews.", "Editable PDF template upload & text detection\nPrecision coordinate text & photo binding\nClean CSV & CardFlow bundle ingestion\nSingle-card high-resolution proof export", "Enquire for Silver", "/contact", False, 7),
            ("product", "printflow", None, "Gold", "₹69", "studio plan", "Automated multi-up press sheet imposition and dynamic barcode generation.", "Everything in Silver edition\nDynamic 1D Barcode & 2D QR generation per record\n10-up / 25-up PVC sheet imposition layouts\nFront + back duplex pairing automation\nCrop-mark & bleed alignment presets", "Enquire for Gold", "/contact", True, 8),
            ("product", "printflow", None, "Platinum", "₹99", "pro facility plan", "End-to-end automated production queues for commercial card printing houses.", "Multi-operator press queue templates\nDirect CardFlow real-time batch sync\nSelective reprint batch generation\nCustom press sheet sizing & RIP profiles\nDedicated workflow engineering & priority care", "Enquire for Platinum", "/contact", False, 9),
            # EazeFlow
            ("product", "eazeflow", None, "Starter", "₹99", "Browser Only", "100 essential everyday file, image, and document utilities in the browser.", "100 Practical Utilities\nBrowser Only (Web Access)\nSame Fast Processing Speed\nZero Ads & Private Processing", "Enquire for Starter", "/contact", False, 10),
            ("product", "eazeflow", None, "Professional", "₹199", "Web + Windows App", "200 utilities with both Web access and offline Windows desktop application support.", "200 Practical Utilities\nWeb & Windows Application\n3 AI Automated Task Features\nSame Fast Processing Speed (Offline Ready)", "Enquire for Professional", "/contact", True, 11),
            ("product", "eazeflow", None, "Premium", "₹299", "Web + Windows + Android", "Complete 300+ utility collection across Web, Windows, and Android for printing shops, CSC centres, and offices.", "300+ Complete Utilities\nWeb, Windows & Android App\n10 AI Automated Task Features\nSame Fast Speed (100% Offline)", "Enquire for Premium", "/contact", False, 12),
            # Standalone Tool Lifetime Plans
            ("tool", None, "corelmate", "CorelMate Lifetime License", "₹499", "Lifetime", "One-time single purchase covering every imposition macro, barcode generator, and CSV variable merge tool with zero renewals.", "\n".join(tools_seed[0]["license_features"]), "Get CorelMate Access", "/contact", True, 13),
            ("tool", None, "pdfsmate", "PDFsMate Lifetime License", "₹199", "Lifetime", "One-time purchase unlocking offline compression, bulk merge/split, encryption, watermarks, and image extraction.", "\n".join(tools_seed[1]["license_features"]), "Get PDFsMate Access", "/contact", False, 14),
            ("tool", None, "taskmate", "TaskMate Lifetime License", "₹199", "Lifetime", "One-time purchase with Kanban production boards, delivery countdowns, 1-click WhatsApp updates, and daily Excel exports.", "\n".join(tools_seed[2]["license_features"]), "Get TaskMate Access", "/contact", False, 15),
            ("tool", None, "foldermate", "FolderMate Lifetime License", "₹199", "Lifetime", "One-time lifetime utility with spreadsheet-mapped sorting, regex bulk renaming, SHA-256 duplicate cleanup, and instant undo safety.", "\n".join(tools_seed[3]["license_features"]), "Get FolderMate Access", "/contact", False, 16),
        ]
        for scope, p_slug, t_slug, name, price, bp, desc, feats, cta_t, cta_u, feat, order in pricing_seed:
            prod = product_objs.get(p_slug) if p_slug else None
            tool = tool_objs.get(t_slug) if t_slug else None
            PricingPlan.objects.get_or_create(
                product=prod,
                tool=tool,
                scope=scope,
                name=name,
                defaults={
                    "price": price,
                    "billing_period": bp,
                    "description": desc,
                    "features": feats,
                    "cta_text": cta_t,
                    "cta_url": cta_u,
                    "is_featured": feat,
                    "display_order": order,
                    "is_published": True,
                },
            )

        # 12. Statistics (3)
        stats_seed = [
            ("Software Products", "4", "", "CardFlow, VidyaFlow, PrintFlow, and EazeFlow operational suites", 1),
            ("Service Offerings", "4", "", "Web development, app development, custom software, and business automation", 2),
            ("Productivity Tools", "4", "", "CorelMate, PDFsMate, TaskMate, and FolderMate desktop utilities", 3),
        ]
        for label, val, suffix, desc, order in stats_seed:
            Statistic.objects.get_or_create(
                label=label,
                defaults={
                    "value": val,
                    "suffix": suffix,
                    "description": desc,
                    "display_order": order,
                    "is_published": True,
                },
            )

        # 13. Trusted Clients (3)
        clients_seed = [
            ("Commercial ID Printing Agency Partner", "Commercial Agency", "100k+ Cards Workflow", "Commercial agency handling 30+ schools and colleges using CardFlow for automated data intake, photo extraction, and CorelDRAW print packages.", "/products/cardflow", 1),
            ("Educational Campus Roster Network", "Institutional Client", "Multi-Institution Portal", "Academic verification portals managing tens of thousands of student records, duplicate elimination, and parent approval sign-offs.", "/products/cardflow", 2),
            ("Corporate Identification & Logistics Alliance", "Enterprise Partner", "Tailored Custom Software", "Custom enterprise software and Android mobile apps for frontline verification, photo capture, and high-security PostgreSQL integration.", "/services/custom-software", 3),
        ]
        for cname, ccat, ctag, csum, clink, corder in clients_seed:
            TrustedClient.objects.get_or_create(
                name=cname,
                defaults={
                    "category": ccat,
                    "tag": ctag,
                    "summary": csum,
                    "link_url": clink,
                    "display_order": corder,
                    "is_published": True,
                },
            )

        # 14. Portfolio Projects (3)
        portfolio_seed = [
            ("CardFlow — ID Card Production Management Platform", "cardflow-platform", "Software Product", "Commercial Print Agency Production Workflow", "A specialized enterprise workflow system handling multi-institution ID data, bulk photo matching, and approval cycles.", "Commercial ID card printing agencies routinely handle hundreds of educational institutions, each with completely different Excel sheets, unmatched photo folders, and strict delivery deadlines. CardFlow centralizes this entire operational pipeline. Over 100,000 real production ID records have been managed through CardFlow's multi-stage verification workflows, photo extraction algorithms, and CorelDRAW export utilities.", "React, Django REST Framework, PostgreSQL, Tailwind CSS, Python, Android SDK", "/products/cardflow", 1),
            ("VidyaFlow — Smart School & Campus Management System", "vidyaflow-campus", "Educational ERP", "Smart School & Institutional Management", "Modern unified school administration system covering admissions, attendance, fee collection, and report cards.", "VidyaFlow provides educational institutions with a dependable, single-dashboard management software. It replaces disparate paper registers and ad-hoc spreadsheets with automated student record keeping, instant fee receipt generation, examination marks management, and parent SMS updates.", "React, Django REST, PostgreSQL, Tailwind CSS", "/products/vidyaflow", 2),
            ("EazeFlow — Business Document Utility", "eazeflow-utility", "Productivity Utility", "Corporate Document Normalization & Sanitization", "A lightweight digital utility for high-volume document standardization and batch file conversion.", "Built to solve recurring clerical inefficiencies when ingesting dirty Excel spreadsheets and unformatted Word documents. EazeFlow cleanses, normalizes, and extracts structured datasets with zero cloud data retention for maximum privacy.", "TypeScript, Electron, Node.js, Python Parser", "/products/eazeflow", 3),
        ]
        for ptitle, pslug, pcat, pclient, pshort, pdet, ptech, purl, porder in portfolio_seed:
            PortfolioProject.objects.get_or_create(
                slug=pslug,
                defaults={
                    "title": ptitle,
                    "category": pcat,
                    "client_or_context": pclient,
                    "short_summary": pshort,
                    "detailed_description": pdet,
                    "technologies": ptech,
                    "project_url": purl,
                    "is_featured": True,
                    "display_order": porder,
                    "published_status": True,
                },
            )

        # 15. FAQs (5)
        faqs_seed = [
            ("What does KDR Softwares build and deliver?", "KDR Softwares builds ready-to-use software products (CardFlow, VidyaFlow, PrintFlow, and EazeFlow) alongside Web Development, App Development, Software Development, and Business Automation.", "general", 1),
            ("Do we retain full ownership of custom websites, software, and automation systems?", "Yes. Custom client engagements are delivered on fixed milestones with complete ownership and zero per-seat subscription lock-in.", "services", 2),
            ("How do we choose between a ready-made KDR product and custom development?", "Ready-made products cover ID card production data (CardFlow), school administration (VidyaFlow), A4/A3 card sheet generation & batch photo studio (PrintFlow), and 300+ offline desk utilities (EazeFlow). Custom Web Development, App Development, Software Development, or Business Automation fits tailored operational processes.", "general", 3),
            ("Do we need expensive dedicated servers to run KDR platforms?", "No. Our software is lightweight and runs smoothly on standard Windows 10/11 desktops, laptops, standard browsers, and Android phones.", "general", 4),
            ("How do I schedule a demo, quote, or ongoing technical support?", "Reach our Navlakha, Indore engineering desk directly via WhatsApp, the contact form on this page, or email contact@kdrsoftwares.in for a 15-minute live walkthrough.", "support", 5),
        ]
        for fq, fa, fcat, forder in faqs_seed:
            FAQ.objects.get_or_create(
                question=fq,
                defaults={
                    "answer": fa,
                    "category": fcat,
                    "display_order": forder,
                    "is_published": True,
                },
            )

        self.stdout.write(
            self.style.SUCCESS("CMS default collections verified/seeded cleanly.")
        )
