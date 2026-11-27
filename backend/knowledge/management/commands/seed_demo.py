from datetime import timedelta
from django.core.management.base import BaseCommand
from django.contrib.auth.models import User
from django.utils import timezone
from knowledge.models import Document, ChatSession, Message

class Command(BaseCommand):
    help = "Seeds the demo_client account with realistic sample documents, chats, and token metrics."

    def handle(self, *args, **kwargs):
        demo_user, _ = User.objects.get_or_create(
            username="demo_client",
            defaults={"email": "demo@example.com"},
        )
        demo_user.set_password("DemoPass123!")
        demo_user.save()

        # Clear existing demo data so re-running is clean
        Document.objects.filter(user=demo_user).delete()
        ChatSession.objects.filter(user=demo_user).delete()

        # 1. Create Sample Documents
        hr_doc = Document.objects.create(
            user=demo_user,
            title="Remote Work & Engineering Handbook 2026.pdf",
            file_type="pdf",
            word_count=420,
            extracted_text=(
                "COMPANY REMOTE WORK & ENGINEERING POLICY (2026 EDITION)\n\n"
                "1. Core Collaboration Hours: All engineering and product team members must be available "
                "online between 11:00 AM and 3:00 PM IST for sprint standups, code reviews, and client syncs.\n"
                "2. Home Office Stipend: Full-time employees receive an annual stipend of ₹35,000 for ergonomic "
                "chairs, external monitors, or noise-canceling headphones.\n"
                "3. Deployment Protocol: Production deployments require at least two peer approvals on GitHub PRs "
                "and passing automated CI/CD test suites. Friday evening production deploys are prohibited unless "
                "approved by the CTO for critical hotfixes.\n"
                "4. Paid Time Off: Employees receive 24 days of flexible PTO annually plus 12 public holidays."
            ),
        )

        product_doc = Document.objects.create(
            user=demo_user,
            title="Q4 SaaS Product Roadmap & Pricing.txt",
            file_type="txt",
            word_count=310,
            extracted_text=(
                "Q4 PRODUCT ROADMAP & SUBSCRIPTION TIERS\n\n"
                "Starter Tier ($19/month): Up to 25 documents, 50,000 monthly AI tokens, and standard email support.\n"
                "Pro Tier ($49/month): Unlimited documents, 500,000 monthly AI tokens, API webhook access, and priority support.\n"
                "Enterprise Tier ($199/month): Custom SSO/SAML authentication, dedicated PostgreSQL isolation, and SLA guarantees.\n\n"
                "Key Q4 Deliverables:\n"
                "- Multi-document cross-referencing in chat (Target: November 15)\n"
                "- Slack and Microsoft Teams bot integration (Target: December 10)\n"
                "- CSV & JSON analytics export module (Target: December 20)"
            ),
        )

        # 2. Create Sample Chat Sessions & Token Metrics across the last 5 days
        session1 = ChatSession.objects.create(
            user=demo_user,
            document=hr_doc,
            title="Home office stipend & Friday deploy rules",
        )

        now = timezone.now()

        m1 = Message.objects.create(
            session=session1,
            role="user",
            content="What is the home office stipend amount and can we deploy on Friday evenings?",
        )
        m2 = Message.objects.create(
            session=session1,
            role="assistant",
            content=(
                "Based on the **Remote Work & Engineering Handbook 2026**:\n\n"
                "- **Home Office Stipend:** Employees receive **₹35,000 annually** for ergonomic chairs, monitors, or headphones.\n"
                "- **Friday Deployments:** Friday evening production deployments are **prohibited** unless explicitly approved by the CTO for a critical hotfix."
            ),
            prompt_tokens=310,
            completion_tokens=85,
        )

        session2 = ChatSession.objects.create(
            user=demo_user,
            document=product_doc,
            title="Compare Pro vs Enterprise pricing",
        )

        m3 = Message.objects.create(
            session=session2,
            role="user",
            content="What are the differences between the Pro and Enterprise tiers?",
        )
        m4 = Message.objects.create(
            session=session2,
            role="assistant",
            content=(
                "Here is how **Pro** and **Enterprise** compare:\n\n"
                "- **Pro ($49/month):** Includes 500,000 monthly AI tokens, unlimited documents, API webhook access, and priority support.\n"
                "- **Enterprise ($199/month):** Adds custom SSO/SAML authentication, dedicated PostgreSQL isolation, and SLA guarantees."
            ),
            prompt_tokens=280,
            completion_tokens=78,
        )

        # Spread timestamps over recent days so the 7-day analytics chart looks populated
        Message.objects.filter(id__in=[m1.id, m2.id]).update(created_at=now - timedelta(days=3))
        Message.objects.filter(id__in=[m3.id, m4.id]).update(created_at=now - timedelta(days=1))

        self.stdout.write(self.style.SUCCESS("Successfully seeded demo_client data!"))