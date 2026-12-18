"""
Django settings for KDR Softwares corporate backend.
Production-minded architecture supporting PostgreSQL, DRF, CORS, and modular apps.
"""

from pathlib import Path
import os
import sys
from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent

# Add BASE_DIR to sys.path to enable direct 'apps.xxx' imports
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

# Load .env file
load_dotenv(BASE_DIR / ".env")

# SECURITY WARNING: don't run with debug turned on in production!
DEBUG = os.environ.get("DJANGO_DEBUG", "True").lower() in ("true", "1", "yes")

# SECURITY WARNING: keep the secret key used in production secret!
_DEV_FALLBACK_SECRET = "kdr-corporate-dev-only-secret-key-not-for-prod-use-9938a8e1"
SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "").strip()
if not SECRET_KEY:
    if DEBUG:
        SECRET_KEY = _DEV_FALLBACK_SECRET
    else:
        raise ImproperlyConfigured("DJANGO_SECRET_KEY environment variable is required when DEBUG is False.")
if not DEBUG and (
    len(SECRET_KEY) < 32
    or SECRET_KEY == _DEV_FALLBACK_SECRET
    or "kdr-corporate-prod-secret-key-9938a8e1" in SECRET_KEY
):
    raise ImproperlyConfigured("DJANGO_SECRET_KEY is weak or uses a hardcoded fallback in production.")

ALLOWED_HOSTS = [
    h.strip()
    for h in os.environ.get(
        "DJANGO_ALLOWED_HOSTS",
        "*" if DEBUG else "localhost,127.0.0.1,backend,host.docker.internal,kdrsoftwares.in,www.kdrsoftwares.in,api.kdrsoftwares.in,admin.kdrsoftwares.in,panel.kdrsoftwares.in",
    ).split(",")
    if h.strip()
]

# Application definition
INSTALLED_APPS = [
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.staticfiles",
    # Third-party packages
    "rest_framework",
    "corsheaders",
    # Local KDR Apps
    "apps.core",
    "apps.products",
    "apps.tools",
    "apps.services",
    "apps.portfolio",
    "apps.testimonials",
    "apps.faqs",
    "apps.pricing",
    "apps.enquiries",
    "apps.panel_auth",
    "apps.cms",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",  # Top-level CORS handling
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "kdr_backend.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
            ],
        },
    },
]

WSGI_APPLICATION = "kdr_backend.wsgi.application"

# Database Setup: Supports PostgreSQL natively via DATABASE_URL or environment variables,
# with seamless development SQLite fallback.
DATABASE_URL = os.environ.get("DATABASE_URL")
POSTGRES_DB = os.environ.get("POSTGRES_DB")

if DATABASE_URL:
    import dj_database_url

    DATABASES = {
        "default": dj_database_url.config(
            default=DATABASE_URL,
            conn_max_age=600,
            conn_health_checks=True,
        )
    }
elif POSTGRES_DB:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": POSTGRES_DB,
            "USER": os.environ.get("POSTGRES_USER", "postgres"),
            "PASSWORD": os.environ.get("POSTGRES_PASSWORD", ""),
            "HOST": os.environ.get("POSTGRES_HOST", "localhost"),
            "PORT": os.environ.get("POSTGRES_PORT", "5432"),
        }
    }
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }

# Password validation
AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.CommonPasswordValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.NumericPasswordValidator",
    },
]

# Internationalization
LANGUAGE_CODE = "en-us"
TIME_ZONE = "Asia/Kolkata"
USE_I18N = True
USE_TZ = True

# Static & Media Files
STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STATICFILES_DIRS = []

MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Django REST Framework configuration (Fail-closed defaults; JSON-only in production)
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework.authentication.SessionAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    "DEFAULT_RENDERER_CLASSES": (
        [
            "rest_framework.renderers.JSONRenderer",
            "rest_framework.renderers.BrowsableAPIRenderer",
        ]
        if DEBUG
        else ["rest_framework.renderers.JSONRenderer"]
    ),
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {
        "anon": "120/minute",
        "enquiries": "10/hour",
        "panel_login": "10/minute",
    },
}

# Strict CORS Allowlist & Session Cookie Security (No Wildcard Origins)
CORS_ALLOW_ALL_ORIGINS = False
CORS_ALLOW_CREDENTIALS = True
if DEBUG:
    CORS_ALLOWED_ORIGIN_REGEXES = [
        r"^https?://.*\.trycloudflare\.com$",
        r"^https?://.*\.loca\.lt$",
    ]
CORS_ALLOWED_ORIGINS = (
    [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5188",
        "http://127.0.0.1:5188",
        "http://localhost:5189",
        "http://127.0.0.1:5189",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    if DEBUG
    else []
) + [
    "https://kdrsoftwares.in",
    "https://www.kdrsoftwares.in",
    "https://admin.kdrsoftwares.in",
    "https://panel.kdrsoftwares.in",
]

CSRF_TRUSTED_ORIGINS = (
    [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5188",
        "http://127.0.0.1:5188",
        "http://localhost:5189",
        "http://127.0.0.1:5189",
        "https://*.trycloudflare.com",
        "https://*.loca.lt",
    ]
    if DEBUG
    else []
) + [
    "https://kdrsoftwares.in",
    "https://www.kdrsoftwares.in",
    "https://admin.kdrsoftwares.in",
    "https://panel.kdrsoftwares.in",
]

SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SAMESITE = "Lax"
SESSION_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_SECURE = not DEBUG
SESSION_COOKIE_AGE = 28800
SESSION_COOKIE_DOMAIN = os.environ.get("DJANGO_COOKIE_DOMAIN") or None
CSRF_COOKIE_DOMAIN = os.environ.get("DJANGO_COOKIE_DOMAIN") or None
PANEL_PUBLIC_URL = os.environ.get("PANEL_PUBLIC_URL", "https://admin.kdrsoftwares.in")

# Optional KDR Ecosystem Service URLs (decoupled today; ready for future cross-app integration)
KDR_HOME_URL = os.environ.get("KDR_HOME_URL", "https://kdrsoftwares.in")
KDR_MAIL_URL = os.environ.get("KDR_MAIL_URL", "https://mail.kdrsoftwares.in")
KDR_MAIL_API_URL = os.environ.get("KDR_MAIL_API_URL", "http://127.0.0.1:8001")
KDR_CRUST_URL = os.environ.get("KDR_CRUST_URL", "https://crust.kdrsoftwares.in")
KDR_CRUST_API_URL = os.environ.get("KDR_CRUST_API_URL", "http://127.0.0.1:8002")

# Email Configuration (SMTP)
EMAIL_BACKEND = os.environ.get(
    "EMAIL_BACKEND",
    "django.core.mail.backends.console.EmailBackend"
    if DEBUG
    else "django.core.mail.backends.smtp.EmailBackend",
)
EMAIL_HOST = os.environ.get("EMAIL_HOST", "smtp.gmail.com")
EMAIL_PORT = int(os.environ.get("EMAIL_PORT", 587))
EMAIL_USE_TLS = os.environ.get("EMAIL_USE_TLS", "True").lower() in ("true", "1")
EMAIL_HOST_USER = os.environ.get("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = os.environ.get("EMAIL_HOST_PASSWORD", "")
DEFAULT_FROM_EMAIL = os.environ.get(
    "DEFAULT_FROM_EMAIL", "KDR Softwares <contact@kdrsoftwares.in>"
)
COMPANY_NOTIFICATION_EMAIL = os.environ.get(
    "COMPANY_NOTIFICATION_EMAIL", "contact@kdrsoftwares.in"
)

# Security Headers & HTTPS Hardening
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "strict-origin-when-cross-origin"
X_FRAME_OPTIONS = "DENY"
SECURE_BROWSER_XSS_FILTER = True
SECURE_SSL_REDIRECT = (
    os.environ.get("DJANGO_SECURE_SSL_REDIRECT", "True" if not DEBUG else "False").lower()
    in ("true", "1", "yes")
)
SECURE_REDIRECT_EXEMPT = [r"^api/v1/health/?$"]
SECURE_HSTS_SECONDS = 31536000 if not DEBUG else 0
SECURE_HSTS_INCLUDE_SUBDOMAINS = not DEBUG
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
