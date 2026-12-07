# ai-ranking-aggregator

Static aggregator for my-ai-leaderboard rankings (format ranking/0.1). Read README.md first. Sibling project: ../my-ai-leaderboard (its docs/SPEC.md, in Portuguese, has the aggregator design; its CLAUDE.md the fixed decisions).

- Light by design (owner, 06/12/2026): static generator in TypeScript run by Node, no runtime deps, no JS in pages, no database. Not Laravel.
- English only in code, docs and UI.
- The framework never depends on this site; this site only reads published ranking.json files.
- Never present example data as real: template rankings stay out of scales unless `--include-examples`, and then every page says "Example data".
- Scales: registry tests and criteria only; blind votes only; no `sample:` judges; min evidence N1 by default; unlinked groups are shown apart, nothing is imputed.
- `build` must only replace its MANAGED paths in --out (the web root has other files).
- Published with examples (owner, 06/12/2026) by scripts/deploy.sh; cron in the coder crontab, hourly at :23 (log cache/deploy.log). The repo is private on GitHub. The pre-launch "Coming Soon" page is backed up in cache/backup/.
