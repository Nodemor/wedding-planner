#!/usr/bin/env bash
# Gives an account the admin panel. Sign up on the site first, then:
#   sudo bash /var/www/wedding-platform/repo/deploy/make-admin.sh you@example.com
set -Eeuo pipefail
[[ $EUID -eq 0 ]] || { echo "Run with sudo." >&2; exit 1; }
[[ -n "${1:-}" ]] || { echo "Usage: sudo bash $0 you@example.com" >&2; exit 1; }
set -a
# shellcheck disable=SC1091
. /etc/wedding-platform/api.env
set +a
cd /var/www/wedding-platform/current
exec sudo -u wedding --preserve-env=NODE_ENV,DATABASE_URL,AUTH_SECRET,MIGRATIONS_DIR,DATA_DIR node api/index.cjs make-admin "$1"
