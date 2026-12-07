#!/usr/bin/env bash
# Fetch every ranking, rebuild the site and publish it into the web root.
# Run by cron: hourly, and every 5 minutes with --if-requested, which builds only
# when the site asked for it (a ranking submitted or hidden: community/rebuild is
# newer than the last build). Only the paths the build manages are replaced; other
# files in the web root (docs/, robots.txt…) are left alone.
# Env: WEBROOT (required), NODE (default: node on PATH or nvm), CHROME_PATH (for
#      assets/og.png; skipped without it). Server-specific values go in
#      scripts/deploy.env (not in git), which is read first if it exists.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck source=/dev/null
[ -f "$here/scripts/deploy.env" ] && . "$here/scripts/deploy.env"
webroot="${WEBROOT:?set WEBROOT, for example in scripts/deploy.env}"
node="${NODE:-$(command -v node || ls -1 "$HOME"/.nvm/versions/node/v22*/bin/node 2>/dev/null | tail -1)}"
[ -x "$node" ] || { echo "node not found: set NODE" >&2; exit 3; }
exec 9>"$here/cache/.deploy.lock" 2>/dev/null || { mkdir -p "$here/cache"; exec 9>"$here/cache/.deploy.lock"; }
flock -n 9 || { echo "$(date -Is) another run is in progress"; exit 0; }
export CHROME_PATH="${CHROME_PATH:-}"
cd "$here"
if [ "${1:-}" = "--if-requested" ]; then
  [ -e "$webroot/community/rebuild" ] || exit 0
  [ -e cache/last-build ] && [ ! "$webroot/community/rebuild" -nt cache/last-build ] && exit 0
fi
# Keep the log short (cron appends to it).
log="$here/cache/deploy.log"
if [ -f "$log" ] && [ "$(wc -l < "$log")" -gt 4000 ]; then tail -n 2000 "$log" > "$log.tmp" && cat "$log.tmp" > "$log" && rm -f "$log.tmp"; fi
touch cache/last-build
echo "$(date -Is) start"
"$node" src/cli.ts all --include-examples --out "$webroot"
# The web server reads through an ACL.
for p in index.html assets data t r _local examples api c mcp .htaccess feed.xml sitemap.xml submit report rules privacy 404.html; do
  [ -e "$webroot/$p" ] && setfacl -R -m u:www-data:rX "$webroot/$p"
done
echo "$(date -Is) done"
