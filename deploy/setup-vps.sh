#!/usr/bin/env bash
# One-time setup of the wedding platform on an Ubuntu 24.04 or 26.04 VPS.
#
#   curl -fsSL https://raw.githubusercontent.com/Nodemor/wedding-planner/main/deploy/setup-vps.sh -o setup-wedding.sh
#   sudo bash setup-wedding.sh --domain wedding.example.com --email you@example.com
#
# Made to share a server with other sites. It adds its own user, database, services and nginx site, and
# leaves everything else alone: no system upgrade, no firewall changes, no edits to other sites.
# Safe to run again: the database, passwords and settings are kept.
set -Eeuo pipefail

REPO_URL="https://github.com/Nodemor/wedding-planner.git"
BRANCH="main"
DOMAIN=""
EMAIL=""
APP_NAME="Wedding Platform"
BASE=/var/www/wedding-platform
DATA=/var/lib/wedding-platform
APP_USER=wedding
API_PORT=4310
WEB_PORT=3310

while [[ $# -gt 0 ]]; do
  case "$1" in
    --domain) DOMAIN="${2:-}"; shift 2 ;;
    --email) EMAIL="${2:-}"; shift 2 ;;
    --name) APP_NAME="${2:-}"; shift 2 ;;
    --repo) REPO_URL="${2:-}"; shift 2 ;;
    --branch) BRANCH="${2:-}"; shift 2 ;;
    -h | --help) sed -n '2,10p' "$0"; exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 1 ;;
  esac
done

say() { printf '\n\033[1;33m> %s\033[0m\n' "$*"; }
die() { printf '\n\033[1;31mx %s\033[0m\n\n' "$*" >&2; exit 1; }
trap 'die "Setup stopped at line $LINENO. Fix the problem above and run it again (it is safe to re-run)."' ERR

[[ $EUID -eq 0 ]] || die "Run with sudo: sudo bash $0"
[[ "$DOMAIN" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || die "Give the address of the site: --domain wedding.example.com"
[[ "$APP_NAME" =~ ^[A-Za-z0-9\ .\&-]{2,60}$ ]] || die "Keep --name to letters, digits, spaces, dots, & and dashes."
cd /

# A port someone else uses is only a problem before our own services run.
for pair in "$API_PORT:wedding-api" "$WEB_PORT:wedding-web"; do
  port="${pair%%:*}" unit="${pair##*:}"
  if ! systemctl is-active --quiet "$unit" && ss -ltnH "sport = :$port" | grep -q .; then
    die "Port $port is already used by another program on this server."
  fi
done

say "Packages (only what is missing)"
export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=l
apt-get update -q
apt-get -y -q install --no-upgrade ca-certificates curl git openssl nginx postgresql certbot python3-certbot-nginx
if ! command -v node >/dev/null; then
  curl -fsSL https://deb.nodesource.com/setup_24.x -o /tmp/nodesource_setup.sh
  bash /tmp/nodesource_setup.sh >/dev/null
  apt-get -y -q install nodejs
fi
(($(node -p 'process.versions.node.split(".")[0]') >= 22)) || die "Node.js 22 or newer is needed (found $(node -v))."
echo "node $(node -v), npm $(npm -v), $(psql --version)"

say "App user, folders and code"
id "$APP_USER" >/dev/null 2>&1 || useradd --system --create-home --home-dir "$DATA" --shell /bin/bash "$APP_USER"
install -d -m 755 /var/www
install -d -o "$APP_USER" -g "$APP_USER" -m 755 "$BASE" "$BASE/releases"
install -d -o "$APP_USER" -g "$APP_USER" -m 750 "$DATA" "$DATA/files" "$DATA/next-cache" "$DATA/deploy"
install -d -m 700 /var/backups/wedding-platform
echo "BRANCH=$BRANCH" >"$DATA/deploy/config"
if [[ ! -d "$BASE/repo/.git" ]]; then
  sudo -u "$APP_USER" -H git clone --quiet --branch "$BRANCH" "$REPO_URL" "$BASE/repo"
fi

say "Database"
systemctl enable --now postgresql >/dev/null
for _ in $(seq 1 30); do pg_isready -q && break; sleep 1; done
install -d -m 755 /etc/wedding-platform
if [[ ! -f /etc/wedding-platform/api.env ]]; then
  db_pass=$(openssl rand -hex 24)
  # The app's user owns its database and nothing else. The three roles carry the row-level security rules.
  sudo -u postgres psql -qX -v ON_ERROR_STOP=1 <<SQL
do \$\$ begin
  if not exists (select 1 from pg_roles where rolname = 'wedding') then create role wedding login; end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end \$\$;
alter role wedding password '$db_pass';
grant anon, authenticated, service_role to wedding;
SQL
  if [[ -z "$(sudo -u postgres psql -qXtAc "select 1 from pg_database where datname = 'wedding'")" ]]; then
    sudo -u postgres createdb --owner wedding --encoding UTF8 --template template0 wedding
  fi
  db_port=$(sudo -u postgres psql -qXtAc 'show port')
  (
    umask 077
    cat >/etc/wedding-platform/api.env <<ENV
# Wedding platform API settings (created by deploy/setup-vps.sh). Never commit this file.
NODE_ENV=production
API_HOST=127.0.0.1
API_PORT=$API_PORT
DATABASE_URL=postgresql://wedding:$db_pass@127.0.0.1:$db_port/wedding
# Signs the sessions. Changing it signs everybody out.
AUTH_SECRET=$(openssl rand -hex 32)
# Opens the keys saved in the admin panel under Connections. If it is lost they have to be entered again.
SETTINGS_KEY=$(openssl rand -hex 32)
# Links in emails and the payment gateway use this address.
SITE_URL=https://$DOMAIN
APP_NAME="$APP_NAME"
MIGRATIONS_DIR=$BASE/current/migrations
# Uploaded photos live here, outside the code, so updates never touch them.
DATA_DIR=$DATA/files
ENV
    cat >/etc/wedding-platform/web.env <<ENV
# Wedding platform website settings (created by deploy/setup-vps.sh).
NODE_ENV=production
HOSTNAME=127.0.0.1
PORT=$WEB_PORT
API_INTERNAL_URL=http://127.0.0.1:$API_PORT/api/v1
# enable-https.sh turns this on. Browsers drop the sign-in cookie if it is true on plain http.
COOKIE_SECURE=false
ENV
  )
  echo "database, password and session secret created"
else
  echo "keeping the existing database and /etc/wedding-platform"
fi
# Built into the pages, so a change shows up with the next deploy.
[[ -f "$DATA/deploy/app-name" ]] || printf '%s\n' "$APP_NAME" >"$DATA/deploy/app-name"
chown -R "$APP_USER:$APP_USER" "$DATA/deploy"

say "Services"
install -m 644 "$BASE"/repo/deploy/systemd/wedding-* /etc/systemd/system/
cat >/etc/sudoers.d/wedding-platform <<'SUDO'
# The deploy script (running as wedding) may restart its own two services, nothing else.
wedding ALL=(root) NOPASSWD: /usr/bin/systemctl restart wedding-api wedding-web
SUDO
chmod 440 /etc/sudoers.d/wedding-platform
systemctl daemon-reload
systemctl enable wedding-api wedding-web >/dev/null 2>&1

say "First build (a few minutes)"
sudo -u "$APP_USER" -H bash "$BASE/repo/deploy/deploy.sh"

say "Web server"
site=/etc/nginx/sites-available/wedding-platform
if [[ ! -f "$site" ]]; then
  sed -e "s|__DOMAIN__|$DOMAIN|" -e "s|__WEB_PORT__|$WEB_PORT|" "$BASE/repo/deploy/nginx/wedding-platform.conf" >"$site"
fi
ln -sf "$site" /etc/nginx/sites-enabled/wedding-platform
if ! nginx -t; then
  # Never leave the other sites with a config that cannot reload.
  rm -f /etc/nginx/sites-enabled/wedding-platform
  die "nginx did not accept the new site, so it was taken out again. The other sites keep running."
fi
systemctl reload-or-restart nginx

say "Automatic updates and nightly backups"
systemctl enable --now wedding-deploy.timer wedding-backup.timer >/dev/null 2>&1

https=false
if bash "$BASE/repo/deploy/enable-https.sh" "$DOMAIN" "$EMAIL"; then https=true; fi

trap - ERR
cat <<DONE

$(printf '\033[1;32mThe wedding platform is running\033[0m')

  Site        $([[ $https == true ]] && echo https || echo http)://$DOMAIN
  Updates     every push to $BRANCH goes live after GitHub Actions passes. Log: $DATA/deploy/deploy.log
  Backups     nightly at 03:10 in /var/backups/wedding-platform, kept 14 days
  Admin       sign up on the site, then: sudo bash $BASE/repo/deploy/make-admin.sh you@example.com

DONE
if [[ $https == false ]]; then
  echo "  HTTPS is not on yet. When $DOMAIN points to this server, run:"
  echo "  sudo bash $BASE/repo/deploy/enable-https.sh $DOMAIN ${EMAIL:-you@example.com}"
  echo
fi
