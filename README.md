# ai-ranking-aggregator

The site behind **airankingaggregator.com**: it reads personal AI model rankings published with [my-ai-leaderboard](https://github.com/manuelpaulo/my-ai-leaderboard) (format `ranking/0.1`) and puts the models on **one scale per test**, with the uncertainty in view.

It is a static site generator: no database, no server code, no JavaScript in the pages, no runtime dependencies. Node.js 22.18 or newer runs the TypeScript directly.

```sh
node src/cli.ts all            # fetch every ranking in registry/rankings.json, then build dist/
node src/cli.ts fetch          # only read the rankings (copies in cache/)
node src/cli.ts build          # only build the site from cache/
```

Flags: `--registry <file>` · `--cache <dir>` · `--out <dir>` · `--min-level N0|N1|N2|N3` (default N1) · `--include-examples` (preview with template rankings; every page then says "Example data") · `--json`.

`build` writes into a staging folder, then swaps in only the paths it manages (`index.html`, `assets/`, `data/`, `t/`, `r/`, `_local/`, `examples/`); other files in `--out` are kept.

## Publishing

`scripts/deploy.sh` fetches, builds with the examples and publishes into the web root (`WEBROOT`, and `CHROME_PATH` for the preview image, set in the untracked `scripts/deploy.env`), then gives the web server read access through an ACL (`u:www-data:rX`). A lock stops overlapping runs. Cron runs it hourly:

```
23 * * * * /path/to/ai-ranking-aggregator/scripts/deploy.sh >> /path/to/ai-ranking-aggregator/cache/deploy.log 2>&1
```

## Examples

`examples/pelican` and `examples/battle` are the my-ai-leaderboard templates built as sites (made-up models, pictures and votes). The site publishes them under `/examples/` and, with `--include-examples`, shows them with an "Example data" label everywhere; they never link to real models. Rebuild them with `scripts/update-examples.sh [path to my-ai-leaderboard]`.

## How a ranking gets in

1. The author publishes the ranking (`my-ai-leaderboard build`, GitHub Pages).
2. Its address is added to [`registry/rankings.json`](registry/rankings.json) (the repository is private for now; listing opens later).
3. The next run reads `ranking.json`, checks it and keeps an exact copy of that version (by SHA-256).

Every ranking in the registry is listed. It enters a scale only when:

- the test is a registry test (`use: canon/...`) and the criterion maps to a registry criterion (`maps_to: canon/...`);
- the votes are blind, and none are template example votes (`sample:`);
- the attempts are at least N1 (link to the conversation + exact prompt), by default;
- its models are linked to the others by comparisons. Groups with no model in common are shown apart, never placed on one scale.

A failed attempt loses to every valid attempt of the same ranking. Models are grouped by the maker's model id plus the declared effort.

## Estimate

Bradley-Terry on all blind pairs (ties half, weak prior), the same model as each ranking's own page, shown as the expected win rate against the others. 95% intervals from a two-level bootstrap: rankings are resampled, then the votes inside each one (votes from one ranking are not independent). Fixed seed. Sorted by the lower end of the interval.

Not yet: Plackett-Luce for orderings, judge severity, registry anchors, family and playlist views, voting on rankings.

## Pages

- `/` tests with the top of each scale, the rankings with their status, method, data.
- `/t/<test>/` the full scale and the gallery of results from every ranking (images are loaded from the authors' sites; videos show their poster; posts are linked).
- `/r/<ranking>/` a ranking: author, evidence level, why it is or is not in the scale, its own results.
- `/data/aggregate.json`, `/data/rankings.json`.

## Submissions, reports and moderation

- **Submit** (`/submit/`, `src/api/submit.php`): sign in with GitHub, paste the site's address. The server reads its `ranking.json` (https only, no redirects, public addresses only, 8 MB, 15 s), refuses template example data, and lists it if the person owns it: the site is on `<login>.github.io`, or `author.github` is their login. Listed rankings go to `/community/listed.json`, which the build adds to the registry; `deploy.sh --if-requested` (cron, every 5 minutes) rebuilds when `/community/rebuild` is newer than the last build.
- **Report** (`/report/`, `src/api/report.php`): anyone, no account; a trap field and 5 reports an hour per network origin.
- **Moderation** (`/api/admin.php`): for the logins in `admins` in `private/oauth.json` (default: the owner). Hiding a ranking writes `/community/moderation.json` (slugs only); the build drops it and it cannot be submitted again.
- **Rules** (`/rules/`) and **Privacy** (`/privacy/`), with "delete my data" (`src/api/forget.php`).
- Optional e-mail to moderators on each report and submission: `"notify_email"` in `private/oauth.json`.
- The database is copied once a day to `private/backups/` (last 14 kept); network-origin hashes are cleared after 90 days, reports deleted after a year.

## Feed, sitemap and share cards

`feed.xml` (Atom) lists the rankings newest first; the date a ranking was first seen is kept in `cache/first-seen.json` (or `AGG_STATE_DIR`). `sitemap.xml` lists every page. Ranking pages share with the ranking's own `og.png`; other pages with `assets/og.png`. The build's `.htaccess` sends http and www to https://airankingaggregator.com.

## MCP server

`https://airankingaggregator.com/mcp` lets AI assistants read the scales: read-only, no sign-in, no state (`src/api/mcp.php`, Streamable HTTP with plain JSON replies; the build's `.htaccess` routes `/mcp` to it). Tools: `list_scales`, `get_scale`, `find_model`, `list_rankings`, over the same `data/aggregate.json` the site publishes. Opened in a browser, it shows how to connect.

```sh
claude mcp add --transport http airankingaggregator https://airankingaggregator.com/mcp
```

## Development

```sh
pnpm install          # TypeScript and Node types, for the typecheck only
pnpm test
pnpm typecheck
```

Code: Apache-2.0. Aggregate data: CC-BY-4.0; each ranking's data keeps its author's license.
