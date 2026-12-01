"""
Database seeding script for KDR Softwares.
Populates verified company data, products, services, FAQs, and stats with strict adherence to truthfulness.
"""

import os
import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "kdr_backend.settings")
django.setup()

from apps.core.models import SiteSettings, Statistic, TrustedClient
from apps.products.models import Product, ProductFeature
from apps.services.models import Service, ServiceBenefit
from apps.portfolio.models import PortfolioProject
from apps.testimonials.models import Testimonial
from apps.faqs.models import FAQ
from apps.pricing.models import PricingPlan


def seed():
    print("=== Seeding KDR Softwares database ===")

    # 1. Site Settings
    settings, _ = SiteSettings.objects.get_or_create(pk=1)
    settings.company_name = "KDR Softwares"
    settings.tagline = "Practical Software Products & Custom Technology Solutions"
    settings.hero_headline = (
        "We turn complex operations into powerful digital solutions."
    )
    settings.hero_subheadline = (
        "From innovative software products to custom-built technology, we help businesses "
        "simplify operations, work smarter and grow through technology."
    )
    settings.footer_description = (
        "KDR Softwares develops practical software products and custom technology solutions "
        "that help businesses simplify complex operations, improve productivity and scale with confidence."
    )
    settings.general_email = "contact@kdrsoftwares.in"
    settings.support_email = "support@kdrsoftwares.in"
    settings.location_text = "Navlakha, Indore, Madhya Pradesh, India"
    settings.map_embed_url = "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d14723.364964673898!2d75.8711467!3d22.6974786!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3962fd27dbbc1c79%3A0xe5f9be8f9b98ff30!2sNavlakha%2C%20Indore%2C%20Madhya%20Pradesh!5e0!3m2!1sen!2sin!4v1700000000000!5m2!1sen!2sin"
    settings.social_linkedin = "https://linkedin.com/company/kdrsoftwares"
    settings.social_twitter = "https://x.com/kdrsoftwares"
    settings.social_github = "https://github.com/kdrsoftwares"
    settings.social_youtube = "https://youtube.com/@kdrsoftwares"
    settings.meta_title = (
        "KDR Softwares — Software Products & Custom Technology Solutions"
    )
    settings.meta_description = (
        "KDR Softwares builds practical software products like CardFlow and provides "
        "high-performance custom software, web, mobile, and AI solutions for businesses."
    )
    settings.save()
    print("  [OK] SiteSettings configured")

    # 2. Statistics
    Statistic.objects.all().delete()
    Statistic.objects.create(
        label="Software Platforms",
        value="4",
        suffix="Products",
        description="CardFlow, VidyaFlow, PrintFlow & EazeFlow",
        display_order=1,
        is_published=True,
    )
    Statistic.objects.create(
        label="Engineering Solutions",
        value="4",
        suffix="Services",
        description="Web, app, custom software & business automation",
        display_order=2,
        is_published=True,
    )
    Statistic.objects.create(
        label="Productivity Utilities",
        value="4",
        suffix="Tools",
        description="CorelMate, PDFsMate, TaskMate & FolderMate",
        display_order=3,
        is_published=True,
    )
    print("  [OK] Statistics seeded")

    # 2.1 Trusted Client Cards
    TrustedClient.objects.all().delete()
    TrustedClient.objects.create(
        name="Commercial ID Printing Agency Partner",
        category="Commercial Agency",
        tag="100k+ Cards Workflow",
        summary="Commercial agency handling 30+ schools and colleges using CardFlow for automated data intake, photo extraction, and CorelDRAW print packages.",
        image_url="https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=300&q=80",
        link_url="/products/cardflow",
        display_order=1,
        is_published=True,
    )
    TrustedClient.objects.create(
        name="Educational Campus Roster Network",
        category="Institutional Client",
        tag="Multi-Institution Portal",
        summary="Academic verification portals managing tens of thousands of student records, duplicate elimination, and parent approval sign-offs.",
        image_url="https://images.unsplash.com/photo-1523240795612-9a054b0db644?w=300&q=80",
        link_url="/products/cardflow",
        display_order=2,
        is_published=True,
    )
    TrustedClient.objects.create(
        name="Corporate Identification & Logistics Alliance",
        category="Enterprise Partner",
        tag="Tailored Custom Software",
        summary="Custom enterprise software and Android mobile apps for frontline verification, photo capture, and high-security PostgreSQL integration.",
        image_url="https://images.unsplash.com/photo-1504384308090-c894fdcc538d?w=300&q=80",
        link_url="/services/custom-software",
        display_order=3,
        is_published=True,
    )
    print("  [OK] Trusted Client Cards seeded")

    # 3. Products
    Product.objects.all().delete()

    cardflow = Product.objects.create(
        name="CardFlow",
        slug="cardflow",
        tagline="ID-Card Data Management & Production Workflow Platform",
        short_description="An end-to-end data intake, verification, and production workflow engine purpose-built for commercial ID-card printing agencies.",
        full_description=(
            "CardFlow is an ID-card data management and production workflow platform designed specifically for commercial ID-card printing agencies. "
            "It eliminates data bottlenecks by handling multi-institution client rosters, Excel and Word spreadsheets, embedded photo extraction, "
            "automated facial and filename photograph matching, duplicate detection, and staff approval hierarchies.\n\n"
            "Important note: CardFlow manages data and production workflows. Printing agencies use CorelDRAW or their preferred external software "
            "for physical card layout design and printing. CardFlow and VidyaFlow are actively progressing along an integrated roadmap toward "
            "direct print-ready card generation and intelligent template mapping."
        ),
        status="active",
        product_url="/products/cardflow",
        accent_color="#2563EB",
        is_featured=True,
        display_order=1,
    )

    cardflow_features = [
        (
            "Multiple Institution Management",
            "Maintain distinct isolated workspaces, data rules, and staff permissions for schools, colleges, and corporations.",
            "Layers",
            False,
            1,
        ),
        (
            "Dynamic Tables & Custom Fields",
            "Create custom data schemas per institution with configurable field types, validations, and auto-computed attributes.",
            "Database",
            False,
            2,
        ),
        (
            "Excel & Word Data Imports",
            "Robust data intake pipeline supporting raw Excel sheets and formatted Word document rosters without manual retyping.",
            "FileSpreadsheet",
            False,
            3,
        ),
        (
            "Embedded Photo Extraction",
            "Automatically detect, crop, and extract embedded student and staff photographs from Word documents and PDFs.",
            "ScanFace",
            False,
            4,
        ),
        (
            "Bulk Photograph Matching",
            "Match thousands of unorganized photo files to student records using smart roll number, admission number, and name algorithms.",
            "FolderSync",
            False,
            5,
        ),
        (
            "Student & Employee Records Management",
            "Centralized, searchable record repository with full lifecycle tracking from raw draft to approved print run.",
            "Users",
            False,
            6,
        ),
        (
            "Automated Duplicate Detection",
            "Identify duplicate roll numbers, repetitive admissions, and mismatched names before costly print runs occur.",
            "ShieldAlert",
            False,
            7,
        ),
        (
            "Data Verification & Approval Workflows",
            "Multi-stage verification portal where institutions can review, correct, and officially approve records online.",
            "FileCheck",
            False,
            8,
        ),
        (
            "Staff Roles & Permissions",
            "Granular operator, verifier, and agency administrator access controls for secure data handling.",
            "KeyRound",
            False,
            9,
        ),
        (
            "Reprint & Revision Management",
            "Effortlessly track replacement requests, lost cards, and data revisions with clear historical audits.",
            "RotateCcw",
            False,
            10,
        ),
        (
            "Multi-Format Production Exports",
            "Generate production packages formatted for CorelDRAW, Excel spreadsheets, Word summaries, and organized ZIP photo archives.",
            "Download",
            False,
            11,
        ),
        (
            "Android Companion Application",
            "Field-ready mobile application for on-campus verification, photo capture, and instantaneous record lookup.",
            "Smartphone",
            False,
            12,
        ),
        (
            "Intelligent PDF Design Interpretation",
            "Roadmap capability: Automatic extraction and layout mapping from existing client PDF templates directly into print workflows.",
            "Wand2",
            True,
            13,
        ),
        (
            "VidyaFlow Integrated Card Generation",
            "Roadmap capability: Native automated rendering of print-ready card layouts directly inside the workflow pipeline.",
            "Printer",
            True,
            14,
        ),
    ]

    for title, desc, icon, is_roadmap, order in cardflow_features:
        ProductFeature.objects.create(
            product=cardflow,
            title=title,
            description=desc,
            icon_name=icon,
            is_roadmap=is_roadmap,
            display_order=order,
        )

    vidyaflow = Product.objects.create(
        name="VidyaFlow",
        slug="vidyaflow",
        tagline="Smart School Management & Campus Administration System",
        short_description="A unified, modern school management system designed to streamline admissions, attendance, fees, grading, and parent communications.",
        full_description=(
            "VidyaFlow is an intelligent, modern school management system designed for K-12 schools, colleges, and educational institutions. "
            "It unifies everyday school administration into a single intuitive platform—automating student and staff records, "
            "RFID/biometric attendance tracking, multi-tier fee structures and receipts, timetable management, examination report cards, "
            "and real-time parent-school communication notifications."
        ),
        status="active",
        product_url="/products/vidyaflow",
        accent_color="#0D9488",
        is_featured=True,
        display_order=2,
    )

    vidyaflow_features = [
        (
            "Student & Staff Roster Management",
            "Unified admissions, identity records, staff assignments, and multi-branch roll generation.",
            "GraduationCap",
            False,
            1,
        ),
        (
            "Automated Attendance & SMS Alerts",
            "Daily attendance tracking with automated SMS and app alerts sent directly to parents.",
            "CalendarCheck2",
            False,
            2,
        ),
        (
            "Dynamic Fee Collection & Receipts",
            "Configurable fee categories, installment tracking, penalty rules, and instant printable/SMS receipts.",
            "Receipt",
            False,
            3,
        ),
        (
            "Examinations, Marks & Report Cards",
            "Customizable grading rubrics, term marks entry, and automated board-standard printable report cards.",
            "FileSpreadsheet",
            False,
            4,
        ),
        (
            "Timetable & Classroom Allocation",
            "Conflict-free scheduling for teachers, classrooms, and subject periods.",
            "Clock",
            False,
            5,
        ),
        (
            "Parent Communication Portal",
            "Instant announcements, event notices, homework assignments, and emergency broadcasts.",
            "Bell",
            False,
            6,
        ),
    ]

    for title, desc, icon, is_roadmap, order in vidyaflow_features:
        ProductFeature.objects.create(
            product=vidyaflow,
            title=title,
            description=desc,
            icon_name=icon,
            is_roadmap=is_roadmap,
            display_order=order,
        )

    printflow = Product.objects.create(
        name="PrintFlow",
        slug="printflow",
        tagline="ID Card Generation & Batch Photo Studio",
        short_description="Generate print-ready A4/A3 ID card sheets from CardFlow, CorelMate, PDF or image templates—plus extract, crop, and edit batch portraits from ZIP, folder, Excel or Word.",
        full_description=(
            "PrintFlow combines automated ID card sheet generation with a dedicated Batch Photo Studio. "
            "Connect data from CardFlow or spreadsheets, map fields onto CorelMate, editable PDF, or image templates scaled cleanly to A4/A3—and extract, "
            "crop, retouch, and export batch portraits from ZIP archives, folders, Excel files, or Word documents."
        ),
        status="active",
        product_url="/products/printflow",
        accent_color="#0062E3",
        is_featured=True,
        display_order=3,
    )

    printflow_features = [
        ("CardFlow & Spreadsheet Data Sync", "Connect validated student or staff rosters from CardFlow or spreadsheets directly into templates.", "GitMerge", False, 1),
        ("CorelMate, PDF & Image Templates", "Map fields onto CorelMate layouts, editable PDFs, or image masters and generate A4/A3 print sheets.", "Layout", False, 2),
        ("ZIP, Folder, Excel & Word Photo Extraction", "Pull embedded portraits directly from ZIP archives, local folders, Excel sheets, or Word files.", "FolderSync", False, 3),
        ("Smart Cropping, Editing & ZIP Export", "Auto-crop and retouch portraits in batch, then save to a destination folder or downloadable ZIP.", "Download", False, 4),
    ]

    for title, desc, icon, is_roadmap, order in printflow_features:
        ProductFeature.objects.create(
            product=printflow,
            title=title,
            description=desc,
            icon_name=icon,
            is_roadmap=is_roadmap,
            display_order=order,
        )

    eazeflow = Product.objects.create(
        name="EazeFlow",
        slug="eazeflow",
        tagline="300+ Offline Desk & File Automation Utilities",
        short_description="Offline Windows desktop suite offering 300+ utilities for spreadsheets, PDFs, portrait cropping, OCR, and daily file normalization.",
        full_description=(
            "EazeFlow is a collection of 300+ offline digital productivity, spreadsheet, PDF, and image utilities organized into 10 focused workspaces. "
            "Built for teams that process messy Excel dumps, PDFs, and batch documents daily—with zero cloud uploads."
        ),
        status="active",
        product_url="/products/eazeflow",
        accent_color="#7C3AED",
        is_featured=True,
        display_order=4,
    )

    eazeflow_features = [
        ("300+ Practical Desk Utilities", "Spreadsheet cleanup, PDF merging/splitting, portrait tools, typing helpers, and OCR across 10 workspaces.", "Sparkles", False, 1),
        ("Spreadsheet Deduplication & Normalization", "Clean invalid characters, standardize phone numbers, fix casing, and remove duplicates locally.", "FileSpreadsheet", False, 2),
        ("Batch PDF, Word & Photo Tools", "Compress, split, rename, crop, and normalize documents and portrait folders rapidly.", "FileText", False, 3),
        ("100% Offline Local Execution", "Runs natively on standard Windows PCs so client rosters never leave your machine.", "Shield", False, 4),
    ]

    for title, desc, icon, is_roadmap, order in eazeflow_features:
        ProductFeature.objects.create(
            product=eazeflow,
            title=title,
            description=desc,
            icon_name=icon,
            is_roadmap=is_roadmap,
            display_order=order,
        )

    print("  [OK] Products & Features seeded")

    # 4. Services (Clean 4 Revised Services: Web, App, Software, Business Automation)
    Service.objects.all().delete()

    web_dev = Service.objects.create(
        name="Web Development",
        slug="web-development",
        short_description="High-speed business websites, institutional web portals, and browser dashboards built cleanly in React, TypeScript, and Django.",
        full_description=(
            "We build fast web applications, corporate websites, institutional portals, and role-based browser consoles "
            "engineered with React, TypeScript, Tailwind CSS, and Django REST APIs."
        ),
        icon_name="Globe",
        display_order=1,
        is_active=True,
    )
    for title, desc, order in [
        (
            "Custom Websites & Portals",
            "Clean, responsive layouts across desktop, tablet, and mobile browsers.",
            1,
        ),
        (
            "Clean Modern Architecture",
            "Built with React, TypeScript, and structured backend APIs for long-term clarity.",
            2,
        ),
        (
            "Fast Load & CMS Control",
            "Sub-second page speed with built-in admin content management.",
            3,
        ),
    ]:
        ServiceBenefit.objects.create(
            service=web_dev, title=title, description=desc, display_order=order
        )

    app_dev = Service.objects.create(
        name="App Development",
        slug="app-development",
        short_description="Offline-ready Android mobile applications and native Windows desktop software synchronized with cloud databases.",
        full_description=(
            "We build field-ready React Native Android mobile apps and Electron Windows desktop applications "
            "engineered for rapid data entry, camera capture, offline caching, and real-time synchronization with Django and PostgreSQL."
        ),
        icon_name="Code2",
        display_order=2,
        is_active=True,
    )
    for title, desc, order in [
        (
            "Mobile & Desktop Parity",
            "Tailored field companion and workstation tools with continuous synchronization.",
            1,
        ),
        (
            "Offline-First Resiliency",
            "Local storage and queueing so fieldwork continues uninterrupted when connectivity drops.",
            2,
        ),
        (
            "Secure Cloud Integration",
            "Token-authenticated REST APIs maintaining audit trails and database integrity.",
            3,
        ),
    ]:
        ServiceBenefit.objects.create(
            service=app_dev, title=title, description=desc, display_order=order
        )

    custom_software = Service.objects.create(
        name="Software Development",
        slug="custom-software",
        short_description="Custom desktop and web business software engineered around your exact internal processes and operational data.",
        full_description=(
            "Off-the-shelf tools often force businesses to compromise their workflows. KDR Softwares designs and builds custom software systems "
            "from the ground up—including internal workflow tools, database systems, custom ERPs, and specialized operations software."
        ),
        icon_name="Code2",
        display_order=3,
        is_active=True,
    )
    for title, desc, order in [
        (
            "Tailored Operational Fit",
            "Built around the way your team actually handles records, approvals, and daily work.",
            1,
        ),
        (
            "Reliable Backend Foundations",
            "Powered by Python, Django REST Framework, PostgreSQL, and clean API integrations.",
            2,
        ),
        (
            "Full Ownership",
            "Maintain direct control of your software system without restrictive per-seat licensing.",
            3,
        ),
    ]:
        ServiceBenefit.objects.create(
            service=custom_software, title=title, description=desc, display_order=order
        )

    business_solutions = Service.objects.create(
        name="Business Automation",
        slug="business-solutions",
        short_description="Deterministic workflow automation, spreadsheet/document extraction pipelines, and API/WhatsApp orchestration.",
        full_description=(
            "We help organizations replace repetitive spreadsheets and manual copy-paste tasks with deterministic automation pipelines—"
            "covering automated Excel/Word/PDF data extraction, validation sweeps, batch image framing, and WhatsApp/API workflow triggers."
        ),
        icon_name="Workflow",
        display_order=4,
        is_active=True,
    )
    for title, desc, order in [
        (
            "Bulk Document & Data Extraction",
            "Reduce repetitive clerical steps in importing, matching, and validating messy files.",
            1,
        ),
        (
            "System & Export Integration",
            "Connect databases cleanly with print tools, Excel sheets, PDFs, and WhatsApp triggers.",
            2,
        ),
        (
            "Practical Implementation",
            "Focused directly on measurable time savings and day-to-day operational reliability.",
            3,
        ),
    ]:
        ServiceBenefit.objects.create(
            service=business_solutions,
            title=title,
            description=desc,
            display_order=order,
        )

    print("  [OK] Services & Benefits seeded")

    # 5. Portfolio
    PortfolioProject.objects.all().delete()
    PortfolioProject.objects.create(
        title="CardFlow — ID Card Production Management Platform",
        slug="cardflow-platform",
        category="Software Product",
        client_or_context="Commercial Print Agency Production Workflow",
        short_summary="A specialized enterprise workflow system handling multi-institution ID data, bulk photo matching, and approval cycles.",
        detailed_description=(
            "Commercial ID card printing agencies routinely handle hundreds of educational institutions, each with completely different Excel sheets, "
            "unmatched photo folders, and strict delivery deadlines. CardFlow centralizes this entire operational pipeline. Over 100,000 real production "
            "ID records have been managed through CardFlow's multi-stage verification workflows, photo extraction algorithms, and CorelDRAW export utilities."
        ),
        technologies="React, Django REST Framework, PostgreSQL, Tailwind CSS, Python, Android SDK",
        project_url="/products/cardflow",
        is_featured=True,
        display_order=1,
        published_status=True,
    )
    PortfolioProject.objects.create(
        title="VidyaFlow — Smart School & Campus Management System",
        slug="vidyaflow-campus",
        category="Educational ERP",
        client_or_context="Smart School & Institutional Administration",
        short_summary="Modern unified school administration system covering admissions, attendance, fee collection, and report cards.",
        detailed_description=(
            "VidyaFlow provides educational institutions with a dependable, single-dashboard management platform. "
            "It replaces disparate paper registers and ad-hoc spreadsheets with automated student record keeping, "
            "instant fee receipt generation, examination marks management, and parent SMS updates."
        ),
        technologies="React, Django REST, PostgreSQL, Tailwind CSS",
        project_url="/products/vidyaflow",
        is_featured=True,
        display_order=2,
        published_status=True,
    )
    PortfolioProject.objects.create(
        title="PrintFlow — ID Card Sheet Generator & Batch Photo Studio",
        slug="printflow-engine",
        category="Automation Engine",
        client_or_context="Commercial Print Workflow & Portrait Processing",
        short_summary="A4/A3 ID card sheet generator and ZIP/folder/Excel/Word batch photo cropping and editing engine.",
        detailed_description=(
            "PrintFlow bridges CardFlow data and CorelMate, editable PDF, or image templates to produce A4/A3 printable ID card sheets—"
            "alongside a dedicated batch photo studio that extracts, crops, and retouches portraits into clean folders or ZIP archives."
        ),
        technologies="Python, Template Mapping, Batch Image Processing, REST APIs",
        project_url="/products/printflow",
        is_featured=True,
        display_order=3,
        published_status=True,
    )
    PortfolioProject.objects.create(
        title="EazeFlow — Business Document Utility",
        slug="eazeflow-utility",
        category="Productivity Utility",
        client_or_context="Corporate Document Normalization & Sanitization",
        short_summary="A lightweight digital utility for high-volume document standardization and batch file conversion.",
        detailed_description=(
            "Built to solve recurring clerical inefficiencies when ingesting dirty Excel spreadsheets and unformatted Word documents. "
            "EazeFlow cleanses, normalizes, and extracts structured datasets with zero cloud data retention for maximum privacy."
        ),
        technologies="TypeScript, Electron, Node.js, Python Parser",
        project_url="/products/eazeflow",
        is_featured=True,
        display_order=4,
        published_status=True,
    )
    print("  [OK] Portfolio projects seeded")

    # 6. Testimonial (1 genuine testimonial from MVP stage customer)
    Testimonial.objects.all().delete()
    Testimonial.objects.create(
        customer_name="Commercial ID Agency Partner",
        designation="Operations Lead",
        company="Commercial Identification & Print Services",
        testimonial_text=(
            "Before adopting CardFlow during its early MVP rollout, handling disparate data formats and manually matching student photos for dozens of schools "
            "every academic season consumed weeks of manual effort and led to costly reprints. CardFlow's multi-institution structure and automated photo "
            "matching transformed our workflow turnaround and drastically reduced errors."
        ),
        related_product=cardflow,
        display_order=1,
        is_published=True,
    )
    print("  [OK] Genuine Testimonial seeded")

    # 7. FAQs
    FAQ.objects.all().delete()
    faqs_data = [
        # Substantive Company & Engineering FAQs
        (
            "Who owns the source code and data for custom software built by KDR Softwares?",
            "You retain 100% intellectual property and full source code ownership upon project delivery, with zero ongoing vendor lock-in or per-seat runtime licensing fees.",
            "general",
            1,
        ),
        (
            "Should our business choose a KDR product or commission a custom software build?",
            "Choose our ready-made platforms when your operations center on ID card production data (CardFlow), school administration (VidyaFlow), A4/A3 card sheet & photo studio workflows (PrintFlow), or 300+ offline desk utilities (EazeFlow). For bespoke internal tools, web/app builds, or deterministic automation workflows tailored to unique rules, our engineering team delivers custom software.",
            "general",
            2,
        ),
        (
            "What infrastructure or hardware is required to run KDR platforms and tools?",
            "Our web applications run securely on standard cloud VPS and web browsers, while our desktop utilities run directly on ordinary Windows 10/11 office PCs without requiring dedicated servers or continuous internet connection.",
            "support",
            3,
        ),
        (
            "Can KDR Softwares maintain existing websites or automate legacy spreadsheet workflows?",
            "Yes. We routinely take over maintenance, SSL/security updates, and speed optimization for existing websites—and replace manual Excel, PDF, and copy-paste tasks with reliable AI and Python automation pipelines.",
            "services",
            4,
        ),
        # Product-specific FAQs (used on product detail pages)
        ("What is CardFlow?", "CardFlow is an ID-card data management and production workflow platform designed specifically for commercial ID-card printing agencies to manage institutions, extract photos, detect duplicates, and export clean bundles for CorelDRAW.", "products", 5),
        ("Does CardFlow design and print the physical ID cards directly?", "CardFlow currently manages the critical data intake, verification, photo matching, and production export workflows. Printing agencies use CorelDRAW or their preferred design software for physical layout and printing. Direct design interpretation and automated print-ready rendering via PrintFlow are actively on our development roadmap.", "products", 6),
        ("What is VidyaFlow?", "VidyaFlow is a complete school management system built to unify admissions, daily attendance with parent SMS alerts, dynamic fee collection receipts, timetables, and printable report cards.", "products", 7),
        ("What is PrintFlow and EazeFlow?", "PrintFlow generates A4/A3 ID card sheets from CardFlow data and CorelMate/PDF/image templates plus batch photo extraction, cropping, and editing from ZIP, folder, Excel, or Word. EazeFlow provides 300+ offline Windows desk and file utilities.", "products", 8),
    ]

    for q, a, cat, order in faqs_data:
        FAQ.objects.create(
            question=q, answer=a, category=cat, display_order=order, is_published=True
        )

    print("  [OK] FAQs seeded")

    # 8. Pricing
    PricingPlan.objects.all().delete()
    # CardFlow
    PricingPlan.objects.create(
        product=cardflow,
        name="Starter",
        price="₹1,499",
        billing_period="/ month (+ ₹4,999 setup)",
        description="",
        features="All Features (Full Automation Software)\nShared CardFlow Domain\nShared CardFlow Android App\n1x Speed (15 Live Users)",
        cta_text="Enquire for Starter",
        cta_url="/contact",
        is_featured=False,
        display_order=1,
        is_published=True,
    )
    PricingPlan.objects.create(
        product=cardflow,
        name="Professional",
        price="₹1,999",
        billing_period="/ month (+ ₹4,999 setup)",
        description="",
        features="All in Starter Included\nCustom Domain Website\nCustom Mobile App\nPrintFlow, CorelMate & TaskMate Compatible\n2x Speed (40 Live Users)",
        cta_text="Enquire for Professional",
        cta_url="/contact",
        is_featured=True,
        display_order=2,
        is_published=True,
    )
    PricingPlan.objects.create(
        product=cardflow,
        name="Business",
        price="₹2,999",
        billing_period="/ month (+ ₹4,999 setup)",
        description="",
        features="All in Professional Included\nCustom Admin Panel with Landing Page\nHandwritten Form OCR\nVidyaFlow Compatible\nOffline Desktop App\n3x Speed (75 Live Users)",
        cta_text="Enquire for Business",
        cta_url="/contact",
        is_featured=False,
        display_order=3,
        is_published=True,
    )

    # VidyaFlow
    PricingPlan.objects.create(
        product=vidyaflow,
        name="Starter",
        price="₹3,999",
        billing_period="per school / annual",
        description="",
        features="20 Essential School Modules\n500 Students Capacity\nAdd Students: ₹10 / student / yr\nAdmissions, Fees & Attendance",
        cta_text="Enquire for Starter",
        cta_url="/contact",
        is_featured=False,
        display_order=4,
        is_published=True,
    )
    PricingPlan.objects.create(
        product=vidyaflow,
        name="Professional",
        price="₹6,999",
        billing_period="per school / annual",
        description="",
        features="All 30 Unified Modules\n1,000 Students Capacity\nAdd Students: ₹10 / student / yr\nParent SMS, Exams & Timetable",
        cta_text="Enquire for Professional",
        cta_url="/contact",
        is_featured=True,
        display_order=5,
        is_published=True,
    )
    PricingPlan.objects.create(
        product=vidyaflow,
        name="Enterprise",
        price="₹9,999",
        billing_period="per campus / annual",
        description="",
        features="All 30 Modules + Deep AI & Automation\n2,000 Students Capacity (Faster Speed)\nAdd Students: ₹10 / student / yr\nCardFlow ID Sync & Multi-Branch",
        cta_text="Enquire for Enterprise",
        cta_url="/contact",
        is_featured=False,
        display_order=6,
        is_published=True,
    )

    # PrintFlow
    PricingPlan.objects.create(
        product=printflow,
        name="Silver",
        price="₹49",
        billing_period="starter plan",
        description="Fast record-to-template mapping and clean single-card proof previews.",
        features="Editable PDF template upload & text detection\nPrecision coordinate text & photo binding\nClean CSV & CardFlow bundle ingestion\nSingle-card high-resolution proof export",
        cta_text="Enquire for Silver",
        cta_url="/contact",
        is_featured=False,
        display_order=7,
        is_published=True,
    )
    PricingPlan.objects.create(
        product=printflow,
        name="Gold",
        price="₹69",
        billing_period="studio plan",
        description="Automated multi-up press sheet imposition and dynamic barcode generation.",
        features="Everything in Silver edition\nDynamic 1D Barcode & 2D QR generation per record\n10-up / 25-up PVC sheet imposition layouts\nFront + back duplex pairing automation\nCrop-mark & bleed alignment presets",
        cta_text="Enquire for Gold",
        cta_url="/contact",
        is_featured=True,
        display_order=8,
        is_published=True,
    )
    PricingPlan.objects.create(
        product=printflow,
        name="Platinum",
        price="₹99",
        billing_period="pro facility plan",
        description="End-to-end automated production queues for commercial card printing houses.",
        features="Multi-operator press queue templates\nDirect CardFlow real-time batch sync\nSelective reprint batch generation\nCustom press sheet sizing & RIP profiles\nDedicated workflow engineering & priority care",
        cta_text="Enquire for Platinum",
        cta_url="/contact",
        is_featured=False,
        display_order=9,
        is_published=True,
    )

    # EazeFlow
    PricingPlan.objects.create(
        product=eazeflow,
        name="Starter",
        price="₹99",
        billing_period="Browser Only",
        description="",
        features="100 Practical Utilities\nBrowser Only (Web Access)\nSame Fast Processing Speed\nZero Ads & Private Processing",
        cta_text="Enquire for Starter",
        cta_url="/contact",
        is_featured=False,
        display_order=10,
        is_published=True,
    )
    PricingPlan.objects.create(
        product=eazeflow,
        name="Professional",
        price="₹199",
        billing_period="Web + Windows App",
        description="",
        features="200 Practical Utilities\nWeb & Windows Application\n3 AI Automated Task Features\nSame Fast Processing Speed (Offline Ready)",
        cta_text="Enquire for Professional",
        cta_url="/contact",
        is_featured=True,
        display_order=11,
        is_published=True,
    )
    PricingPlan.objects.create(
        product=eazeflow,
        name="Premium",
        price="₹299",
        billing_period="Web + Windows + Android",
        description="",
        features="300+ Complete Utilities\nWeb, Windows & Android App\n10 AI Automated Task Features\nSame Fast Processing Speed (100% Offline)",
        cta_text="Enquire for Premium",
        cta_url="/contact",
        is_featured=False,
        display_order=12,
        is_published=True,
    )

    PricingPlan.objects.create(
        product=None,
        name="Custom Software Development",
        price="Milestone Quotation",
        billing_period="milestone-based delivery",
        description="Tailor-made software systems, automated workflow engines, and enterprise web or mobile applications built to your exact specifications.",
        features="Detailed requirements analysis & architectural blueprint\nTailored full-stack implementation (React + Django + PostgreSQL)\nFull source code ownership with no per-user fees\nRole-based access control and security hardening\nAPI integration with your existing legacy systems\nDedicated QA testing and production deployment\nStructured post-launch warranty and support",
        cta_text="Request Custom Proposal",
        cta_url="/contact",
        is_featured=False,
        display_order=13,
        is_published=True,
    )
    print("  [OK] Pricing Plans seeded")

    print("\n[SUCCESS] Database seeding completed successfully!")


if __name__ == "__main__":
    seed()
