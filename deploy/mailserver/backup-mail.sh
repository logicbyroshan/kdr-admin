#!/usr/bin/env bash
# Automated Backup Script for KDR Softwares Mail Platform
# Backs up PostgreSQL mail tables, Maildir storage, Rspamd/DKIM keys, and Django attachments.

set -euo pipefail

BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/kdr-mail}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
TARGET_DIR="${BACKUP_ROOT}/${TIMESTAMP}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
POSTGRES_DB="${POSTGRES_DB:-kdr_db}"
POSTGRES_USER="${POSTGRES_USER:-postgres}"

mkdir -p "${TARGET_DIR}"

echo "[1/4] Backing up PostgreSQL database (${POSTGRES_DB})..."
pg_dump -U "${POSTGRES_USER}" -F c -f "${TARGET_DIR}/kdr_db.dump" "${POSTGRES_DB}"

echo "[2/4] Backing up Maildir data & Postfix/Dovecot/Rspamd DKIM config..."
if [ -d /var/mail/kdr ]; then
  tar -czf "${TARGET_DIR}/mailserver_data.tar.gz" -C /var/mail/kdr mail-data mail-state config
fi

echo "[3/4] Backing up Django mail attachments..."
if [ -d /projects/apps/kdr/backend/shared/media/mail ]; then
  tar -czf "${TARGET_DIR}/django_mail_attachments.tar.gz" -C /projects/apps/kdr/backend/shared/media mail
elif [ -d /var/www/kdr/backend/media/mail ]; then
  tar -czf "${TARGET_DIR}/django_mail_attachments.tar.gz" -C /var/www/kdr/backend/media mail
fi
chmod 700 "${BACKUP_ROOT}" "${TARGET_DIR}"

echo "[4/4] Generating SHA256 manifest & pruning backups older than ${RETENTION_DAYS} days..."
(cd "${TARGET_DIR}" && sha256sum * > SHA256SUMS)
find "${BACKUP_ROOT}" -mindepth 1 -maxdepth 1 -type d -mtime +"${RETENTION_DAYS}" -exec rm -rf {} +

echo "Backup completed cleanly at ${TARGET_DIR}"
