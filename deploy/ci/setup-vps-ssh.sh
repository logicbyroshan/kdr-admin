#!/usr/bin/env bash
# Shared pinned-ED25519 SSH setup helper for KDR Softwares GitHub Actions workflows.
# Used identically by deploy-connection-test.yml and production-deploy.yml.
#
# Usage: setup-vps-ssh.sh <SSH_WORK_DIR>
# Reads secrets strictly from environment variables (never prints secret values):
#   KDR_DEPLOY_HOST, KDR_DEPLOY_USER, KDR_DEPLOY_PORT, KDR_DEPLOY_SSH_KEY, KDR_DEPLOY_KNOWN_HOSTS
# Writes sanitized connection metadata into <SSH_WORK_DIR>/ssh_env.sh (mode 0600).

set -euo pipefail
umask 077

if [[ $# -ne 1 ]]; then
  echo "[SSH SETUP ERROR] Usage: setup-vps-ssh.sh <SSH_WORK_DIR>" >&2
  exit 1
fi

SSH_DIR="$1"
mkdir -p "$SSH_DIR"
chmod 700 "$SSH_DIR"

for var in KDR_DEPLOY_HOST KDR_DEPLOY_USER KDR_DEPLOY_PORT KDR_DEPLOY_SSH_KEY KDR_DEPLOY_KNOWN_HOSTS; do
  if [[ -z "${!var:-}" ]]; then
    echo "[SSH SETUP ERROR] Missing required deployment secret: ${var}" >&2
    exit 1
  fi
done

CLEAN_HOST="$(printf '%s' "$KDR_DEPLOY_HOST" | tr -d '\r' | xargs)"
CLEAN_USER="$(printf '%s' "$KDR_DEPLOY_USER" | tr -d '\r' | xargs)"
CLEAN_PORT="$(printf '%s' "$KDR_DEPLOY_PORT" | tr -d '\r' | xargs)"

if [[ -z "$CLEAN_HOST" || -z "$CLEAN_USER" || -z "$CLEAN_PORT" ]]; then
  echo "[SSH SETUP ERROR] Empty deployment host, user, or port after trimming." >&2
  exit 1
fi

if [[ "$CLEAN_USER" == "root" ]]; then
  echo "[SECURITY ERROR] Refusing root SSH connection; expected dedicated kdr-deploy account." >&2
  exit 1
fi

if [[ ! "$CLEAN_PORT" =~ ^[0-9]+$ ]] || (( CLEAN_PORT < 1 || CLEAN_PORT > 65535 )); then
  echo "[SSH SETUP ERROR] Invalid KDR_DEPLOY_PORT value." >&2
  exit 1
fi

if [[ "$CLEAN_PORT" == "22" ]]; then
  SSH_HOST_SPEC="$CLEAN_HOST"
else
  SSH_HOST_SPEC="[${CLEAN_HOST}]:${CLEAN_PORT}"
fi

if [[ "$CLEAN_HOST" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]]; then
  HOST_KIND="IPv4"
else
  HOST_KIND="hostname"
fi

KEY_FILE="${SSH_DIR}/deploy_key"
KNOWN_HOSTS_FILE="${SSH_DIR}/known_hosts"
ENV_FILE="${SSH_DIR}/ssh_env.sh"

printf '%s\n' "$KDR_DEPLOY_SSH_KEY" | tr -d '\r' > "$KEY_FILE"
printf '%s\n' "$KDR_DEPLOY_KNOWN_HOSTS" | tr -d '\r' > "$KNOWN_HOSTS_FILE"
chmod 600 "$KEY_FILE" "$KNOWN_HOSTS_FILE"

EXPECTED_FP="SHA256:0joydAoqWUmRZdqgIqixa/e0jiGCAp18XxOKPdreI7I"
EXPECTED_ED25519_PUB="ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIAU8tMuOfK9dX3rU8b1Damkx05swFr0vqdcbE8yCBz7O"

ACTUAL_FP="$(ssh-keygen -lf "$KNOWN_HOSTS_FILE" 2>/dev/null | awk '/\(ED25519\)/ {print $2; exit}')"
if [[ -z "$ACTUAL_FP" || "$ACTUAL_FP" != "$EXPECTED_FP" ]]; then
  echo "[SSH SECURITY ERROR] Known hosts ED25519 fingerprint (${ACTUAL_FP:-none}) does not match pinned (${EXPECTED_FP})." >&2
  exit 1
fi

SECRET_PUB="$(awk '{for(i=1;i<=NF-1;i++) if($i=="ssh-ed25519"){print $i" "$(i+1); exit}}' "$KNOWN_HOSTS_FILE")"
if [[ "$SECRET_PUB" != "$EXPECTED_ED25519_PUB" ]]; then
  echo "[SSH SECURITY ERROR] Known hosts ED25519 public key does not match pinned VPS key." >&2
  exit 1
fi

EXACT_MATCH="no"
if ssh-keygen -F "$SSH_HOST_SPEC" -f "$KNOWN_HOSTS_FILE" >/dev/null 2>&1; then
  EXACT_MATCH="yes"
else
  # Bind verified pinned ED25519 key to exact SSH target identifier (supports IPv4 & non-22 ports cleanly)
  printf '%s %s\n' "$SSH_HOST_SPEC" "$EXPECTED_ED25519_PUB" >> "$KNOWN_HOSTS_FILE"
fi

POST_CHECK="no"
if ssh-keygen -F "$SSH_HOST_SPEC" -f "$KNOWN_HOSTS_FILE" >/dev/null 2>&1; then
  POST_CHECK="yes"
fi

KEY_FP="$(ssh-keygen -lf "$KEY_FILE" 2>/dev/null | awk '{print $2; exit}')"
if [[ -z "$KEY_FP" ]]; then
  echo "[SSH SETUP ERROR] Unable to parse deployment SSH private key fingerprint." >&2
  exit 1
fi

echo "=== Safe SSH Host Verification Diagnostics ==="
echo "SSH target identifier kind : ${HOST_KIND} (port=${CLEAN_PORT})"
echo "Host spec in secret matched: ${EXACT_MATCH}"
echo "Matching known_hosts ready : ${POST_CHECK}"
echo "Pinned ED25519 fingerprint : ${ACTUAL_FP}"
echo "Loaded deploy key fp       : ${KEY_FP}"
echo "StrictHostKeyChecking      : yes (UserKnownHostsFile explicit, IdentitiesOnly=yes, BatchMode=yes)"

if [[ "$POST_CHECK" != "yes" ]]; then
  echo "[SSH SETUP ERROR] Matching known_hosts entry still missing after verification." >&2
  exit 1
fi

{
  printf 'SSH_HOST=%q\n' "$CLEAN_HOST"
  printf 'SSH_USER=%q\n' "$CLEAN_USER"
  printf 'SSH_PORT=%q\n' "$CLEAN_PORT"
  printf 'SSH_HOST_SPEC=%q\n' "$SSH_HOST_SPEC"
  printf 'SSH_KEY_FILE=%q\n' "$KEY_FILE"
  printf 'SSH_KNOWN_HOSTS_FILE=%q\n' "$KNOWN_HOSTS_FILE"
} > "$ENV_FILE"
chmod 600 "$ENV_FILE"
