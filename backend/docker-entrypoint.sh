#!/bin/sh
set -eu

run_web() {
    exec gunicorn kdr_backend.wsgi:application --bind 0.0.0.0:8000 --workers "${GUNICORN_WORKERS:-3}" --timeout "${GUNICORN_TIMEOUT:-120}"
}

if [ "${1:-}" = "web" ]; then run_web; fi

python manage.py migrate --noinput
python manage.py collectstatic --noinput

if [ -n "${ADMIN_PASSWORD:-}" ]; then
  SHOULD_BOOTSTRAP=$(python -c "
import os, django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'kdr_backend.settings')
django.setup()
from django.contrib.auth import get_user_model
User = get_user_model()
uname = os.environ.get('ADMIN_USERNAME', 'kdr_admin')
force = os.environ.get('BOOTSTRAP_ADMIN_ON_START', 'false').lower() in ('1', 'true', 'yes')
print('yes' if (force or not User.objects.filter(username=uname).exists()) else 'no')
")
  if [ "$SHOULD_BOOTSTRAP" = "yes" ]; then
    python manage.py bootstrap_admin --username "${ADMIN_USERNAME:-kdr_admin}" --email "${ADMIN_EMAIL:-contact@kdrsoftwares.in}"
  fi
fi

if [ "${AUTO_SEED_DEFAULTS:-true}" = "true" ]; then
  NEEDS_SEED=$(python -c "
import os, django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'kdr_backend.settings')
django.setup()
from apps.products.models import Product
print('yes' if Product.objects.count() == 0 else 'no')
")
  if [ "$NEEDS_SEED" = "yes" ]; then
    python manage.py seed_cms_defaults
  fi
fi

if [ "${1:-}" = "init" ]; then exit 0; fi
run_web
