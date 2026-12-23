#!/usr/bin/env bash
# Free HTTPS certificate for the wedding platform (Let's Encrypt, renews by itself).
#   sudo bash enable-https.sh wedding.example.com you@example.com
# First point the domain's DNS A record to this server. The email is optional.
set -Eeuo pipefail

DOMAIN="${1:-}"
EMAIL="${2:-}"
die() { printf '\nx %s\n\n' "$*" >&2; exit 1; }
[[ $EUID -eq 0 ]] || die "Run with sudo."
[[ "$DOMAIN" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || die "Usage: sudo bash $0 wedding.example.com [you@example.com]"

my_ips=" $(hostname -I) "
domain_ip=$(getent ahostsv4 "$DOMAIN" | awk 'NR==1{print $1}' || true)
[[ -n "$domain_ip" ]] || die "$DOMAIN does not resolve yet. Add an A record pointing to $(hostname -I | awk '{print $1}')."
[[ "$my_ips" == *" $domain_ip "* ]] || die "$DOMAIN points to $domain_ip, but this server is$my_ips. Correct the A record."

args=(--nginx --non-interactive --agree-tos --redirect --keep-until-expiring -d "$DOMAIN")
if [[ -n "$EMAIL" ]]; then args+=(-m "$EMAIL"); else args+=(--register-unsafely-without-email); fi
certbot "${args[@]}"

sed -i 's/^COOKIE_SECURE=.*/COOKIE_SECURE=true/' /etc/wedding-platform/web.env
systemctl restart wedding-web
echo "https://$DOMAIN is on."
