#!/usr/bin/env bash
# Turns two-step sign-in off for someone who lost their phone and their recovery codes. Check who is asking first:
#   sudo bash /var/www/wedding-platform/repo/deploy/reset-two-step.sh you@example.com
set -Eeuo pipefail
[[ $EUID -eq 0 ]] || { echo "Run with sudo." >&2; exit 1; }
[[ -n "${1:-}" ]] || { echo "Usage: sudo bash $0 you@example.com" >&2; exit 1; }
set -a
# shellcheck disable=SC1091
. /etc/wedding-platform/api.env
set +a
cd /var/www/wedding-platform/current
exec sudo -u wedding --preserve-env=NODE_ENV,DATABASE_URL,AUTH_SECRET,MIGRATIONS_DIR,DATA_DIR node api/index.cjs reset-two-step "$1"
