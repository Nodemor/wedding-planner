#!/usr/bin/env bash
# Runs every minute (wedding-deploy.timer). Asks GitHub for the newest commit on main, waits for its
# GitHub Actions checks, and puts it live with deploy.sh when they pass.
#
#   Pause:   sudo systemctl stop wedding-deploy.timer
#   Resume:  sudo systemctl start wedding-deploy.timer
set -Eeuo pipefail

main() {
  local BASE="${BASE:-/var/www/wedding-platform}" STATE="${STATE:-/var/lib/wedding-platform/deploy}"
  local BRANCH=main latest state
  # shellcheck disable=SC1091
  [[ -f "$STATE/config" ]] && source "$STATE/config"

  cd "$BASE/repo"
  latest=$(git ls-remote origin "refs/heads/$BRANCH" | cut -f1)
  [[ "$latest" =~ ^[0-9a-f]{40}$ ]] || { echo "could not reach GitHub"; exit 0; }
  [[ "$latest" == "$(cat "$STATE/deployed" 2>/dev/null)" || "$latest" == "$(cat "$STATE/failed" 2>/dev/null)" ]] && exit 0

  state=$(checks "$latest")
  case "$state" in
    success) exec /bin/bash "$BASE/repo/deploy/deploy.sh" "$latest" ;;
    failure)
      echo "$latest" >"$STATE/failed"
      echo "$(date '+%F %T') checks failed for ${latest:0:7}, not putting it live" | tee -a "$STATE/deploy.log"
      ;;
    *) echo "waiting for the checks on ${latest:0:7} ($state)" ;;
  esac
}

# success, failure or pending, from GitHub's public API. The repository has to be public for this.
checks() {
  local repo json
  repo=$(git remote get-url origin | sed -E 's#^(https://([^@/]*@)?|git@)github\.com[:/]##; s#\.git$##')
  json=$(curl -fsS --max-time 15 -H 'Accept: application/vnd.github+json' -H 'User-Agent: wedding-deploy' \
    "https://api.github.com/repos/$repo/commits/$1/check-runs?per_page=100") || { echo unreachable; return; }
  node -e '
    const runs = JSON.parse(require("fs").readFileSync(0, "utf8")).check_runs ?? [];
    const good = ["success", "skipped", "neutral"];
    if (runs.some((r) => r.status === "completed" && !good.includes(r.conclusion))) console.log("failure");
    // Until the last job of the CI workflow is there and done, the picture is not complete.
    else if (!runs.some((r) => r.name === "Browser tests") || runs.some((r) => r.status !== "completed")) console.log("pending");
    else console.log("success");
  ' <<<"$json"
}

main "$@"
exit
