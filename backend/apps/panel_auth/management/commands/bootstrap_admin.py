"""
Secure management command for bootstrapping or updating a KDR Panel administrator.
Replaces the legacy hardcoded create_admin.py script.
"""
import getpass
import os
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.management.base import BaseCommand, CommandError
from apps.panel_auth.models import AdminProfile, PanelSecurityPolicy

User = get_user_model()


class Command(BaseCommand):
    help = 'Create or promote a KDR Panel administrator account with role assignment.'

    def add_arguments(self, parser):
        parser.add_argument('--username', default=os.environ.get('ADMIN_USERNAME', 'kdr_admin'))
        parser.add_argument('--email', default=os.environ.get('ADMIN_EMAIL', 'contact@kdrsoftwares.in'))
        parser.add_argument(
            '--role',
            default=AdminProfile.ROLE_SUPER_ADMIN,
            choices=[c[0] for c in AdminProfile.ROLE_CHOICES],
        )
        parser.add_argument('--password-env', default='ADMIN_PASSWORD')

    def handle(self, *args, **options):
        username = options['username']
        email = options['email']
        role = options['role']
        password = os.environ.get(options['password_env'])

        user = User.objects.filter(username=username).first()
        if user is None:
            if not password:
                password = getpass.getpass(f'Enter strong password for new user "{username}": ')
            validate_password(password)
            user = User.objects.create_user(
                username=username,
                email=email,
                password=password,
                is_staff=(role == AdminProfile.ROLE_SUPER_ADMIN),
                is_superuser=(role == AdminProfile.ROLE_SUPER_ADMIN),
            )
            self.stdout.write(self.style.SUCCESS(f'Created user "{username}".'))
        else:
            if password:
                validate_password(password, user=user)
                user.set_password(password)
            user.is_staff = role == AdminProfile.ROLE_SUPER_ADMIN
            user.is_superuser = role == AdminProfile.ROLE_SUPER_ADMIN
            user.save()
            self.stdout.write(self.style.SUCCESS(f'Updated existing user "{username}".'))

        profile, _ = AdminProfile.objects.update_or_create(
            user=user,
            defaults={'role': role, 'failed_login_attempts': 0, 'locked_until': None},
        )
        PanelSecurityPolicy.get_active()
        self.stdout.write(self.style.SUCCESS(f'Assigned panel role: {profile.get_role_display()}'))

