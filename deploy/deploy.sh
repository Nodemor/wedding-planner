#!/usr/bin/env bash
# Puts one commit live: build it in its own folder, switch over, check it, and go back if it does not work.
# The running version is not touched until the new one is ready.
#
#   sudo -u wedding -H bash /var/www/wedding-platform/repo/deploy/deploy.sh [commit]
#
# Started by auto-deploy.sh after GitHub Actions passed. Database migrations run when the API starts and
# are not undone when a deploy goes back, so keep them additive.
set -Eeuo pipefail

# All in main(), so bash has read the whole script before `git reset` changes it.
main() {
  BASE="${BASE:-/var/www/wedding-platform}"
  STATE="${STATE:-/var/lib/wedding-platform/deploy}"
  CACHE="${CACHE:-/var/lib/wedding-platform/next-cache}"
  local BRANCH=main
  # shellcheck disable=SC1091
  [[ -f "$STATE/config" ]] && source "$STATE/config"
  [[ $(id -u) -ne 0 ]] || { echo "Run as the app user: sudo -u wedding -H bash $0 $*" >&2; exit 1; }

  exec 9>"$STATE/deploy.lock"
  flock -n 9 || { log "another deploy is already running"; exit 0; }

  cd "$BASE/repo"
  git fetch --quiet origin "$BRANCH"
  local target live release
  target=$(git rev-parse --verify --quiet "${1:-origin/$BRANCH}^{commit}") || { log "unknown commit: ${1:-}"; exit 1; }
  live=$(cat "$STATE/deployed" 2>/dev/null || true)
  if [[ "$target" == "$live" && "${FORCE:-0}" != 1 ]]; then
    log "${target:0:7} is already live"
    exit 0
  fi

  log "deploying ${target:0:7} ($(git log -1 --format=%s "$target" | cut -c1-70))"
  git reset --quiet --hard "$target"
  release="$BASE/releases/$(date +%Y%m%d-%H%M%S)-${target:0:7}"
  if ! build "$release"; then
    rm -rf "$release"
    echo "$target" >"$STATE/failed"
    log "x build failed, the site stays on ${live:0:7}"
    exit 1
  fi

  local previous
  previous=$(readlink "$BASE/current" 2>/dev/null || true)
  switch_to "$release"
  if ! healthy; then
    echo "$target" >"$STATE/failed"
    if [[ -n "$previous" ]]; then
      switch_to "$previous"
      healthy && log "x ${target:0:7} did not start, back on ${live:0:7}" || log "x ${target:0:7} did not start and ${live:0:7} is not healthy either: journalctl -u wedding-api -u wedding-web"
    else
      log "x ${target:0:7} did not start: journalctl -u wedding-api -u wedding-web"
    fi
    exit 1
  fi

  echo "$target" >"$STATE/deployed"
  rm -f "$STATE/failed"
  log "${target:0:7} is live"
  # Keep the last three versions.
  find "$BASE/releases" -mindepth 1 -maxdepth 1 -type d | sort | head -n -3 | while read -r old; do
    [[ "$old" == "$release" ]] || rm -rf "$old"
  done
}

log() {
  local line
  line="$(date '+%F %T') $*"
  echo "$line"
  echo "$line" >>"$STATE/deploy.log"
}

# Every step ends in `|| return 1`: bash ignores `set -e` in a function that is tested with `if`.
build() {
  local release="$1" lock
  lock=$(sha256sum package-lock.json | cut -d' ' -f1)
  if [[ "$(cat node_modules/.lock-hash 2>/dev/null)" != "$lock" ]]; then
    log "installing packages"
    npm ci --no-audit --no-fund --loglevel=error || return 1
    echo "$lock" >node_modules/.lock-hash
  fi
  log "building"
  npm run build --workspace @wedding/api || return 1
  STANDALONE=1 NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_APP_NAME="$(cat "$STATE/app-name" 2>/dev/null || echo 'Wedding Platform')" \
    npm run build --workspace @wedding/web || return 1

  mkdir -p "$release/api" "$release/web" || return 1
  cp -r apps/api/dist/. "$release/api/" || return 1
  cp -r supabase/migrations "$release/migrations" || return 1
  cp -r apps/web/.next/standalone/. "$release/web/" || return 1
  cp -r apps/web/.next/static "$release/web/apps/web/.next/static" || return 1
  cp -r apps/web/public "$release/web/apps/web/public" || return 1
  # Resized photos are kept across versions, in the only place the website may write to.
  rm -rf "$release/web/apps/web/.next/cache" && ln -s "$CACHE" "$release/web/apps/web/.next/cache" || return 1
}

switch_to() {
  ln -sfn "$1" "$BASE/current.next"
  mv -T "$BASE/current.next" "$BASE/current"
  sudo -n /usr/bin/systemctl restart wedding-api wedding-web
}

healthy() {
  local api="${API_PORT:-4310}" web="${WEB_PORT:-3310}"
  for _ in $(seq 1 45); do
    if curl -fsS --max-time 3 "http://127.0.0.1:$api/api/health" >/dev/null 2>&1 &&
      curl -fsS --max-time 10 "http://127.0.0.1:$web/vendors" >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done
  return 1
}

main "$@"
exit
