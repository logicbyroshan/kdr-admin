"""
Idempotent demo analytics & operational stats seeder for local/preview UI visualization.
Seeds realistic Enquiries (with attribution, UTM tags, scores, and 14-day timestamps),
Testimonials, and sample AuditLog activity without touching existing real records.
"""

from datetime import timedelta
from django.core.management.base import BaseCommand
from django.utils import timezone
from apps.enquiries.models import Enquiry
from apps.panel_auth.models import AuditLog
from apps.products.models import Product
from apps.testimonials.models import Testimonial


class Command(BaseCommand):
    help = "Seed realistic mock/demo analytics, leads, testimonials, and dashboard stats."

    def handle(self, *args, **options):
        now = timezone.now()

        demo_enquiries = [
            ("Rakesh Patidar", "BrightLine Print House", "rakesh.patidar@example.in", "+91 98261 10011", "officeflow", "OfficeFlow Professional Demo & Setup", "Handling 28 schools (~42,000 ID cards). Need bulk photo match & CorelDRAW export.", "whatsapp", "25,000-50,000 cards/yr", "/products/officeflow/", "google", "cpc", "season-2026", 94, "converted", 1),
            ("Sunita Verma", "Vidya Sagar Academy", "sunita.verma@example.in", "+91 98262 20022", "formflow", "School ERP for 1,400 Students", "Looking to replace paper fee & attendance registers before April session.", "phone", "1,000-2,000 students", "/products/formflow/", "google", "organic", "school-erp-mp", 89, "qualified", 1),
            ("Manoj Chauhan", "Navrang Digital Studio", "manoj.chauhan@example.in", "+91 98263 30033", "corelmate", "CorelMate X8-2024 Lifetime License", "Need 12x18 PVC card imposition macros and Code128 barcode binding.", "whatsapp", "Single studio workstation", "/tools/corelmate/", "youtube", "video", "print-bureaus", 86, "converted", 2),
            ("Ananya Tiwari", "Narmada Heritage School", "ananya.tiwari@example.in", "+91 98264 40044", "web_development", "Institutional School Website Redesign", "Want mobile-first React site with admission enquiry form and gallery.", "whatsapp", "New website + CMS", "/services/web-development/", "google", "organic", "school-web", 84, "proposal_sent", 3),
            ("Harshvardhan Joshi", "Malwa Card Solutions", "harsh.joshi@example.in", "+91 98265 50055", "printflow", "PrintFlow Platinum Facility Quote", "Evaluating A4/A3 batch sheet imposition directly synced with OfficeFlow.", "phone", "Commercial bureau", "/products/printflow/", "whatsapp", "referral", "season-2026", 92, "qualified", 3),
            ("Deepak Rathore", "Bhopal CSC Hub", "deepak.rathore@example.in", "+91 98266 60066", "eazeflow", "EazeFlow Offline Windows Suite", "35x45mm passport sheet crop and <50KB compression for 4 operator PCs.", "whatsapp", "4 office desktops", "/blog/eazeflow-offline-passport-kb-compression-guide/", "google", "organic", "csc-tools", 81, "converted", 4),
            ("Priya Sharma", "Sankalp Classes Indore", "priya.sharma@example.in", "+91 98267 70077", "app_development", "Android Attendance & Fee App", "Interested in offline-first Android companion app synced with web portal.", "email", "Android + Web Sync", "/services/app-development/", "linkedin", "social", "b2b-mp", 79, "contacted", 5),
            ("Gaurav Solanki", "Central Photo Press", "gaurav.solanki@example.in", "+91 98268 80088", "officeflow", "OfficeFlow Business Plan Onboarding", "Want custom domain portal + handwritten form OCR + offline desktop app.", "whatsapp", "50,000+ cards/yr", "/", "direct", "none", "", 95, "converted", 5),
            ("Neha Dubey", "St. Xavier Convent Office", "neha.dubey@example.in", "+91 98269 90099", "pdfsmate", "PDFsMate Bulk Office Compression", "Need offline PDF merge & password lock for 800+ student dossiers.", "email", "Office admin desk", "/tools/pdfsmate/", "google", "organic", "office-tools", 74, "new", 6),
            ("Vikram Sisodia", "Vindhya Printing Bureau", "vikram.sisodia@example.in", "+91 98270 11122", "taskmate", "TaskMate Counter Job Tracker", "Replacing WhatsApp notes for daily print jobs & WhatsApp pickup alerts.", "whatsapp", "6 print desk operators", "/tools/taskmate/", "whatsapp", "referral", "print-bureaus", 77, "contacted", 7),
            ("Kavita Malviya", "Ujjain Agritech Logistics", "kavita.malviya@example.in", "+91 98271 22233", "custom_software", "Fleet Dispatch & Billing Portal", "Replacing Excel ledgers with PostgreSQL/Django custom web software.", "phone", "Full source ownership", "/services/custom-software/", "linkedin", "social", "b2b-mp", 90, "proposal_sent", 8),
            ("Tarun Saxena", "Apex College Consortium", "tarun.saxena@example.in", "+91 98272 33344", "officeflow", "Multi-Campus OfficeFlow Roster Sync", "Need isolated college workspaces for 6 affiliated institutes.", "whatsapp", "18,000 students", "/blog/id-card-agencies-eliminate-spreadsheet-photo-errors/", "google", "organic", "season-2026", 88, "qualified", 9),
            ("Pooja Agrawal", "Indore Offset Printers", "pooja.agrawal@example.in", "+91 98273 44455", "foldermate", "FolderMate Photo Folder Cleanup", "Sort 12,000 student portraits from camera dumps by scholar number CSV.", "whatsapp", "Windows workstation", "/tools/foldermate/", "youtube", "video", "print-bureaus", 72, "converted", 10),
            ("Amitabh Tiwari", "Satpura Timber Traders", "amitabh.tiwari@example.in", "+91 98274 55566", "business_solutions", "Excel & WhatsApp Invoice Automation", "Automate daily PDF invoice extraction & WhatsApp ledger dispatch.", "phone", "Workflow automation", "/services/business-solutions/", "direct", "none", "", 83, "contacted", 11),
            ("Sonal Jain", "Lotus Public School Dewas", "sonal.jain@example.in", "+91 98275 66677", "formflow", "FormFlow Enterprise Multi-Branch", "Evaluating parent SMS absence alerts + board report cards.", "whatsapp", "2 branches / 2,200 students", "/products/formflow/", "google", "cpc", "school-erp-mp", 91, "new", 12),
            ("Nitin Bhargava", "Bhargava Studio Bhopal", "nitin.bhargava@example.in", "+91 98276 77788", "printflow", "PrintFlow Gold Edition Query", "Testing front + back duplex PVC sheet layout + QR binding.", "whatsapp", "Print bureau", "/products/printflow/", "google", "organic", "print-bureaus", 80, "new", 13),
            ("Meenakshi Kapoor", "Dewas Packaging Works", "meenakshi.kapoor@example.in", "+91 98277 88899", "web_development", "Corporate Catalog & Enquiry Site", "Fast B2B showcase site with WhatsApp product quote capture.", "email", "Company website", "/", "linkedin", "social", "b2b-mp", 69, "qualified", 13),
            ("Devendra Kushwah", "Ashta Digital Print", "devendra.k@example.in", "+91 98278 99900", "officeflow", "OfficeFlow Starter Plan Onboarding", "Starting first school season with 15 live operators.", "whatsapp", "10,000 cards/yr", "/products/officeflow/", "direct", "none", "", 85, "converted", 14),
        ]

        created_enq = 0
        for (
            name, comp, email, phone, etype, subj, msg, pref, ctx,
            src, usrc, umed, ucamp, score, st, days_ago
        ) in demo_enquiries:
            obj, created = Enquiry.objects.get_or_create(
                email=email,
                subject=subj,
                defaults={
                    "full_name": name,
                    "company_name": comp,
                    "phone": phone,
                    "enquiry_type": etype,
                    "message": msg,
                    "preferred_contact_method": pref,
                    "requirement_context": ctx,
                    "source_page": src,
                    "utm_source": usrc,
                    "utm_medium": umed,
                    "utm_campaign": ucamp,
                    "engagement_score": score,
                    "status": st,
                },
            )
            if created:
                created_enq += 1
                Enquiry.objects.filter(pk=obj.pk).update(created_at=now - timedelta(days=days_ago))

        officeflow = Product.objects.filter(slug="officeflow").first()
        formflow = Product.objects.filter(slug="formflow").first()
        printflow = Product.objects.filter(slug="printflow").first()

        demo_testimonials = [
            (
                "Ravi Verma",
                "Operations Director",
                "Apex ID Card Bureau, Indore",
                "OfficeFlow cut our spring school roster cleanup from three weeks to two afternoons with zero roll-number duplicates.",
                officeflow,
                1,
            ),
            (
                "Dr. Meera Kulkarni",
                "Principal",
                "BrightFuture Public School, Bhopal",
                "FormFlow replaced four separate fee and attendance registers in a single week. Parents love the instant SMS receipts.",
                formflow,
                2,
            ),
            (
                "Sandeep Patidar",
                "Production Lead",
                "Pragati Digital Press, Ujjain",
                "Combining PrintFlow with CorelMate saves hours every day on 12x18 PVC trays and portrait cropping.",
                printflow,
                3,
            ),
        ]
        created_tm = 0
        for cname, cdesig, ccomp, ctext, cprod, corder in demo_testimonials:
            _, created = Testimonial.objects.get_or_create(
                customer_name=cname,
                company=ccomp,
                defaults={
                    "designation": cdesig,
                    "testimonial_text": ctext,
                    "related_product": cprod,
                    "display_order": corder,
                    "is_published": True,
                },
            )
            if created:
                created_tm += 1

        if AuditLog.objects.count() < 4:
            demo_logs = [
                ("publish", "homepage_section", "tools", "Published Tools Showcase section live"),
                ("publish", "tool", "corelmate", 'Published tool "CorelMate"'),
                ("update", "site_settings", "1", "Updated Site Settings configuration"),
                ("create", "blog_article", "eazeflow-offline-passport-kb-compression-guide", "Published EazeFlow offline utility guide"),
            ]
            for action, rtype, rid, summ in demo_logs:
                if not AuditLog.objects.filter(summary=summ).exists():
                    AuditLog.objects.create(
                        actor_username="kdr_admin",
                        actor_role="super_admin",
                        action=action,
                        resource_type=rtype,
                        resource_id=rid,
                        summary=summ,
                    )

        self.stdout.write(
            self.style.SUCCESS(
                f"Demo analytics ready: +{created_enq} enquiries ({Enquiry.objects.count()} total), "
                f"+{created_tm} testimonials ({Testimonial.objects.count()} total)."
            )
        )
