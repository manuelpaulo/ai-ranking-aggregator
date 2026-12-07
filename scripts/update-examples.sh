#!/usr/bin/env bash
# Rebuilds the example ranking sites shown by the aggregator (examples/*) from
# the my-ai-leaderboard templates. They are template data: made-up models,
# pictures and votes, and every page says "Example data".
# Usage: scripts/update-examples.sh [path to my-ai-leaderboard]   (CHROME_PATH for og.png)
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
framework="${1:-$here/../my-ai-leaderboard}"
cli="$framework/packages/cli/dist/cli.js"
[ -f "$cli" ] || { echo "build my-ai-leaderboard first (pnpm build in $framework)" >&2; exit 3; }
# Two templates of the framework, and the rankings of this site (examples-src,
# written by scripts/make-examples.ts). Each belongs to one of three made-up
# creators (@user1.demo, @user2.demo, @user3.demo) so the creator pages have
# something to show; the templates get theirs on a copy, the framework is not touched.
# Videos are drawn frame by frame with Playwright (PLAYWRIGHT_RUNTIME) and encoded with ffmpeg.
node "$here/scripts/make-examples.ts" "$framework"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
# Template folder → name here (named after the ranking's title, like the others).
for pair in pelican:my-ai-tests battle:old-vs-new; do
  src="${pair%%:*}" name="${pair#*:}"
  cp -R "$framework/examples/$src" "$tmp/$name"
  sed -i 's|^author:$|author:\n  name: "@user1.demo"|' "$tmp/$name/ranking.yaml"
  node "$cli" build "$tmp/$name" --out "$here/examples/$name" --site-url "https://airankingaggregator.com/examples/$name/"
done
for src in "$here"/examples-src/*/; do
  name="$(basename "$src")"
  node "$cli" lock "$src" --yes >/dev/null
  node "$cli" build "$src" --out "$here/examples/$name" --site-url "https://airankingaggregator.com/examples/$name/"
  # Playable results are served next to the ranking.
  if [ -d "$src/play" ]; then cp -R "$src/play" "$here/examples/$name/"; fi
done
