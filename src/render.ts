// Static pages: home, one page per registry test, one page per ranking.
// The aggregator has its own look (dark masthead, mosaic of results, forest
// plots) so it never passes for one more ranking. The only script is the
// ▲/▼ vote on rankings (assets/votes.js); everything else works without it.
// Results from other sites are shown as <img> only (SVG included: an image
// cannot run scripts); videos show their poster, links and playable results
// open the ranking's own page at that test, in a new tab. In the wall at the top
// a video plays, muted, while the pointer is on it (preload="none" until then).
import type { Aggregate, ScaleRow, SourceView, TestAgg, Tile } from './aggregate.ts';
import { REASONS } from './aggregate.ts';

export const SITE = {
  name: 'AI Ranking Aggregator',
  url: 'https://airankingaggregator.com/',
  framework: 'https://github.com/manuelpaulo/my-ai-leaderboard',
  /** Links to the framework repository (it was private until launch). */
  frameworkPublic: true,
};
/** Version tag for assets/site.css and assets/votes.js (set by the build from their content): the server caches them for years. */
export const ASSET = { v: '' };
const ver = () => (ASSET.v ? `?v=${ASSET.v}` : '');
const framework = (text = 'my-ai-leaderboard') => (SITE.frameworkPublic ? `<a href="${SITE.framework}">${text}</a>` : text);

/** An absolute URL on this site for a path like /examples/x/og.png; full URLs unchanged. */
export const absUrl = (u: string) => (/^https?:\/\//.test(u) ? u : SITE.url + u.replace(/^\//, ''));

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plural = (n: number, w: string, ws = `${w}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? w : ws}`;
const date = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }) : '—');
const TRUST: Record<string, string> = { N0: 'N0 · Declared', N1: 'N1 · Documented', N2: 'N2 · Reproducible', N3: 'N3 · Verified' };
const CATEGORY: Record<string, string> = { svg: 'SVG', image: 'Image', 'html-ui': 'HTML UI', '3d-webgl': '3D / WebGL', 'browser-game': 'Browser game', music: 'Music', video: 'Video', blender: 'Blender', writing: 'Writing', 'ground-truth': 'Ground truth' };

const LOGO = `<svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true"><rect x="2" y="2" width="11" height="11" fill="var(--lime)"/><rect x="15" y="2" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2"/><rect x="2" y="15" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2"/><rect x="15" y="15" width="11" height="11" fill="currentColor"/></svg>`;
export const FAVICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28"><rect width="28" height="28" fill="#0B0D12"/><rect x="4" y="4" width="9" height="9" fill="#C6F432"/><rect x="15.5" y="4.5" width="8" height="8" fill="none" stroke="#fff" stroke-width="1.6"/><rect x="4.5" y="15.5" width="8" height="8" fill="none" stroke="#fff" stroke-width="1.6"/><rect x="15" y="15" width="9" height="9" fill="#fff"/></svg>';

const GITHUB = '<svg width="20" height="20" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>';

export interface Frame {
  root: string;
  title: string;
  description: string;
  path: string;
  sample: boolean;
  /** Absolute URL of the share picture (default: the site's own). */
  image?: string;
  imageAlt?: string;
  /** JSON-LD for search engines. */
  ld?: object;
  /** Extra script in assets/. */
  script?: string;
  noindex?: boolean;
  /** Content of the dark band under the navigation. */
  band: string;
}

export function page(f: Frame, body: string): string {
  const nav = [['Play', '#play'], ['Watch', '#watch'], ['Scales', '#scales'], ['How it works', '#how']]
    .map(([t, h]) => `<a href="${f.root}${h}">${t}</a>`)
    .join('') +
    `<a class="nav-gh" href="${SITE.framework}" rel="noopener">${GITHUB}<span>GitHub</span></a><a class="nav-join" href="${f.root}#join">Join the Community</a>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'self'; connect-src 'self'; media-src 'self' https:; base-uri 'none'; form-action 'none'">
<title>${esc(f.title)}</title>
<meta name="description" content="${esc(f.description)}">
<meta property="og:title" content="${esc(f.title)}">
<meta property="og:description" content="${esc(f.description)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${SITE.name}">
<meta property="og:image" content="${esc(f.image ?? SITE.url + 'assets/og.png')}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(f.imageAlt ?? SITE.name + ': personal AI model rankings on one scale')}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${esc(f.image ?? SITE.url + 'assets/og.png')}">
<meta property="og:url" content="${esc(SITE.url + f.path)}">
<link rel="canonical" href="${esc(SITE.url + f.path)}">
<link rel="alternate" type="application/atom+xml" title="New rankings · ${SITE.name}" href="${SITE.url}feed.xml">${f.ld ? `\n<script type="application/ld+json">${JSON.stringify(f.ld).replace(/</g, '\\u003c')}</script>` : ''}
<meta name="color-scheme" content="light dark">
<link rel="icon" href="${f.root}assets/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${f.root}assets/icons/apple-touch-icon.png">
<link rel="preload" href="${f.root}assets/fonts/inter-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${f.root}assets/fonts/space-grotesk-700.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${f.root}assets/site.css${ver()}">
<script src="${f.root}assets/votes.js${ver()}" defer></script>${f.script ? `\n<script src="${f.root}assets/${f.script}${ver()}" defer></script>` : ''}${f.noindex ? '\n<meta name="robots" content="noindex">' : ''}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="mast">
<div class="in">
<div class="mast-top">
<a class="brand" href="${f.root || './'}">${LOGO}<span>${SITE.name}</span></a>
<nav aria-label="Sections">${nav}</nav>
</div>
${f.band}
</div>
</header>
<main id="main">
${f.sample ? '<p class="in sample"><strong>Includes example data.</strong> Rankings marked “Example data” come from the my-ai-leaderboard templates: made-up creators (@user1.demo, @user2.demo, @user3.demo), models, pictures, videos and votes, there to show how the site works. They are not results of real models. They are declared (N0) and their votes come from the templates, which would keep them out of the scales; they are let in only so the scales have something to show.</p>' : ''}
${body}
</main>
<footer class="foot">
<div class="in">
<span>${SITE.name} reads the open ${framework('ranking/0.1')} format. No ranking depends on this site.</span>
<span>Each ranking’s data keeps its author’s license · aggregate data CC-BY-4.0 · <a href="${SITE.url}feed.xml">RSS: new rankings</a></span>
<span><a href="${SITE.url}submit/">Submit a ranking</a> · <a href="${SITE.url}rules/">Rules</a> · <a href="${SITE.url}privacy/">Privacy</a> · <a href="${SITE.url}report/">Report a problem</a></span>
</div>
</footer>
</body>
</html>
`;
}

/**
 * One result. Games and videos always open their context: the test on the
 * ranking's own page (new tab), never the game or the video on its own.
 * hover: the wall at the top, where a video plays (muted) while the pointer is on it.
 */
function thumb(t: Tile | undefined, o: { caption?: boolean; rank?: number; small?: boolean; open?: boolean; hover?: boolean } = {}): string {
  const img = !t
    ? '<span class="empty">no result</span>'
    : t.failed
      ? `<span class="empty fail">${esc(t.failed)}</span>`
      : t.src
        ? `<img src="${esc(t.src)}" alt="${esc(t.alt)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
        : `<span class="empty">${t.kind === 'link' ? 'post' : 'no preview'}</span>`;
  const badge = o.rank ? `<b class="rank">${o.rank}</b>` : '';
  const ok = !!t && !t.failed;
  const play = ok && t!.kind === 'play';
  const watch = ok && isWatch(t!);
  const where = t ? (t.page.startsWith('/') ? 'the ranking' : hostOf(t.page)) : '';
  const media = o.hover && watch && t!.video && t!.src
    ? `<video src="${esc(t!.video)}" poster="${esc(t!.src)}" muted loop playsinline preload="none" aria-hidden="true"></video>`
    : img;
  const chip = play ? '<span class="play-chip">▶ Play</span>' : watch ? '<span class="watch-chip" aria-hidden="true">▶</span>' : '';
  const kind = ok && t!.kind !== 'image' && !play ? `<i class="kind">${watch ? '▶ video' : '↗ post'}</i>` : '';
  const inner = ok && !o.small && (o.open || o.hover || play)
    ? `<a class="th-play${watch ? ' th-watch' : ''}" href="${esc(t!.page)}" target="_blank" rel="noopener">${media}${o.hover ? kind : chip}<span class="sr-only">${play ? 'Play' : watch ? 'Watch' : 'See'} it on ${esc(where)} (new tab)</span></a>${badge}`
    : `${img}${badge}${kind}${play ? '<i class="kind">▶ play</i>' : ''}`;
  const cap = o.caption && t ? `<figcaption><strong>${esc(t.name)}</strong><span>${esc(t.test)}</span></figcaption>` : '';
  return `<figure class="th${o.small ? ' th-s' : ''}${play ? ' th-p' : ''}${o.hover && watch && t!.video ? ' th-hover' : ''}"${o.small && t ? ` title="${esc(`${t.name} · ${t.test} · by ${t.author}`)}"` : ''}><div class="th-img">${inner}</div>${cap}</figure>`;
}

/** Results to watch: videos, and links to YouTube. */
const isWatch = (t: Tile) => t.kind === 'video' || (t.kind === 'link' && t.platform === 'youtube');

function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return 'another site';
  }
}

/** ▲/▼ on a ranking; shown by assets/votes.js only when voting is open. */
function voteWidget(s: SourceView): string {
  return `<div class="vote" data-slug="${esc(s.slug)}" hidden><button type="button" data-v="1" aria-pressed="false" aria-label="Vote up ${esc(s.title)}">▲</button><button type="button" data-v="-1" aria-pressed="false" aria-label="Vote down ${esc(s.title)}">▼</button><span class="tally" aria-live="polite"></span><span class="vote-msg" role="status"></span></div>`;
}

/** The scale as a forest plot: interval whiskers and a diamond on a 0–100 axis. */
function forest(rows: ScaleRow[], o: { label: string; seen?: boolean }): string {
  const axis = [0, 25, 50, 75, 100].map((v) => `<span style="left:${v}%">${v}</span>`).join('');
  return `<div class="forest${o.seen ? ' with-seen' : ''}" role="list" aria-label="${esc(o.label)}">
<div class="f-head" aria-hidden="true"><span>#</span><span>Model</span><div class="f-axis">${axis}</div><span class="f-val">Est.</span>${o.seen ? '<span class="f-seen-h">Seen in</span>' : ''}</div>
${rows
  .map((r) => {
    const aria = `${r.rank}. ${r.name}: estimated ${Math.round(r.score)} of 100, 95% interval ${Math.round(r.lo)} to ${Math.round(r.hi)}, ${plural(r.n, 'comparison')} in ${plural(r.rankings, 'ranking')}`;
    return `<div class="f-row" role="listitem">
<span class="f-rank">${r.rank}</span>
<span class="f-name"><strong>${esc(r.name)}</strong><small>${esc(r.model)} · ${plural(r.rankings, 'ranking')}</small></span>
<div class="f-plot" role="img" aria-label="${esc(aria)}"><i class="f-ci" style="left:${r.lo.toFixed(1)}%;width:${(r.hi - r.lo).toFixed(1)}%"></i><i class="f-pt" style="left:${r.score.toFixed(1)}%"></i></div>
<span class="f-val">${Math.round(r.score)}</span>
${o.seen ? `<span class="f-seen">${r.tiles.slice(0, 4).map((t) => thumb(t, { small: true })).join('')}</span>` : ''}
</div>`;
  })
  .join('\n')}
</div>`;
}

function apartHtml(t: TestAgg, root: string, srcBySlug: Map<string, SourceView>): string {
  if (!t.apart.length) return '';
  return `<aside class="apart"><h3>Not on this scale</h3><p>Never compared with the models above, directly or through others, so they cannot share a scale. One model in common between two rankings is enough to link them.</p><ul>${t.apart
    .map((g) => `<li><strong>${g.names.map(esc).join(', ')}</strong> · from ${g.rankings.map((s) => `<a href="${root}r/${esc(s)}/">${esc(srcBySlug.get(s)?.title ?? s)}</a>`).join(', ') || 'a ranking'}</li>`)
    .join('')}</ul></aside>`;
}

function pills(s: SourceView): string {
  return `<span class="pills"><span class="pill pill-level">${esc(TRUST[s.trust] ?? s.trust)}</span>${s.example ? '<span class="pill pill-sample">Example data</span>' : ''}${s.counts.playable ? '<span class="pill pill-play">▶ Play</span>' : ''}${sourceTiles(s).some(isWatch) ? '<span class="pill pill-watch">▶ Watch</span>' : ''}<span class="pill ${s.inScale ? 'pill-in' : 'pill-out'}">${s.inScale ? 'In the scales' : 'Listed only'}</span></span>`;
}

function statusLine(s: SourceView, minLevel: string): string {
  if (s.inScale) return `In the scales · ${plural(s.pairsUsed, 'comparison')} used`;
  const reasons = Object.entries(s.excluded).filter(([, n]) => n > 0).map(([k]) => (k === 'low_evidence' ? `attempts below ${minLevel}` : REASONS[k] ?? k));
  return `Listed, not in the scales${reasons.length ? `: ${reasons.join(', ')}` : s.problems.length ? `: ${s.problems[0]}` : ': no blind votes on registry tests yet'}`;
}

function sourceTiles(s: SourceView): Tile[] {
  return s.tests.flatMap((t) => t.rows.map((r) => r.tile).filter((x): x is Tile => !!x && !!x.src));
}

function coverHtml(s: SourceView, alt: string): string {
  return s.og
    ? `<img src="${esc(s.og)}" alt="${esc(alt)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
    : `<span class="cover-grid">${sourceTiles(s).slice(0, 4).map((t) => `<img src="${esc(t.src)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`).join('')}</span>`;
}

/** A person who publishes rankings: everything this site reads from them. */
export interface Creator {
  slug: string;
  label: string;
  url?: string;
  sources: SourceView[];
}

export const creatorSlug = (label: string) => label.toLowerCase().replace(/^@/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'anonymous';

/** Creators, the one with the most rankings first. */
export function creators(a: Aggregate): Creator[] {
  const by = new Map<string, Creator>();
  for (const s of a.sources) {
    const slug = creatorSlug(s.author.label);
    const c = by.get(slug) ?? by.set(slug, { slug, label: s.author.label, url: s.author.url, sources: [] }).get(slug)!;
    c.sources.push(s);
  }
  return [...by.values()].sort((x, y) => y.sources.length - x.sources.length || x.label.localeCompare(y.label));
}

const byLink = (s: SourceView, root: string) => `<a href="${root}c/${esc(creatorSlug(s.author.label))}/">${esc(s.author.label)}</a>`;

function sourceCard(s: SourceView, root: string): string {
  const cats = [...new Set(s.tests.map((t) => CATEGORY[t.category] ?? t.category))].join(' · ');
  return `<article class="src-card">
<a class="cover" href="${root}r/${esc(s.slug)}/" tabindex="-1" aria-hidden="true">${coverHtml(s, '')}</a>
<div class="src-body">
<h3><a href="${root}r/${esc(s.slug)}/">${esc(s.title)}</a></h3>
<p class="by">by ${byLink(s, root)}${s.author.confirmed ? ' <span class="ok" title="' + esc(s.author.how) + '">✓</span>' : ''} · ${esc(cats)}</p>
${pills(s)}
<p class="meta">${plural(s.counts.contenders, 'model')} · ${plural(s.counts.tests, 'test')} · ${plural(s.counts.judgments, 'judgment')} · updated ${date(s.generated_at)}</p>
${voteWidget(s)}
</div>
</article>`;
}

/** Up to n results for the wall: one per model and test, taking turns between tests so it is varied. */
function mosaic(a: Aggregate, n: number): Tile[] {
  const seen = new Set<string>();
  const byTest = new Map<string, Tile[]>();
  for (const t of a.sources.flatMap(sourceTiles)) {
    const k = `${t.key}|${t.test}`;
    if (seen.has(k)) continue;
    seen.add(k);
    (byTest.get(t.test) ?? byTest.set(t.test, []).get(t.test)!).push(t);
  }
  const lists = [...byTest.values()];
  const out: Tile[] = [];
  for (let i = 0; out.length < n && lists.some((l) => l.length > i); i++) for (const l of lists) if (l[i] && out.length < n) out.push(l[i]!);
  return out;
}

/** Up to n tiles, taking turns between tests (the part of the caption before " · ") so the list is varied. */
function takeTurns(tiles: Tile[], n: number): Tile[] {
  const groups = new Map<string, Tile[]>();
  for (const t of tiles) {
    const k = t.test.split(' · ')[0]!;
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(t);
  }
  const lists = [...groups.values()];
  const out: Tile[] = [];
  for (let i = 0; out.length < n && lists.some((l) => l.length > i); i++) for (const l of lists) if (l[i] && out.length < n) out.push(l[i]!);
  return out;
}

function methodHtml(a: Aggregate): string {
  const scale = a.tests.find((t) => t.rows.length >= 2);
  const r1 = scale?.rows[0];
  const r2 = scale?.rows.find((r) => r.score > (r1?.score ?? 0));
  const reading = r1 && r2
    ? `On the ${esc(scale!.title.toLowerCase())} scale, ${esc(r2.name)} has the higher estimate (${Math.round(r2.score)}) but ${esc(r1.name)} is listed above it: ${esc(r1.name)}’s interval starts at ${Math.round(r1.lo)}, ${esc(r2.name)}’s at ${Math.round(r2.lo)}. More votes would narrow both.`
    : 'A model with a high estimate but few votes can sit below one with a lower estimate and many votes.';
  return `<section id="how" class="in colophon" aria-labelledby="m-h">
<div class="sect-head"><h2 id="m-h">How it works</h2><p>From one person’s vibe test to a shared scale, step by step.</p></div>
<div class="how">
<div class="how-block">
<h3>1 · Someone runs a test</h3>
<p>A creator gives the same prompt to several AI models (“draw a pelican riding a bicycle as SVG”, “write a snake game in one HTML file”) and collects what each one made: a picture, a video, a game you can play. With ${framework()} they judge the results <strong>blind</strong>: two results side by side, the model names hidden, pick the better one. Their site publishes the results, the votes and a <code>ranking.json</code> file anyone can read.</p>
</div>
<div class="how-block">
<h3>2 · This site reads it</h3>
<p>Every hour this site fetches each listed ranking, checks it and keeps an exact copy of each version (with its SHA-256), so a ranking cannot be changed quietly afterwards. Each creator gets a page; each result can be opened in its ranking, next to the other models’ answers to the same prompt.</p>
</div>
<div class="how-block">
<h3>3 · Same prompt, or not</h3>
<p><strong>Own tests</strong> use any prompt the creator likes. They are shown here (in Play, Watch and on the creator’s page) but their results only compare within that ranking: another creator’s “cozy cabin” prompt is worded differently, so the results are not answers to the same question.</p>
<p><strong>Shared tests</strong> come from a public registry with the exact prompt text and version, checked by hash, like Simon Willison’s pelican on a bicycle. When two creators run the same shared test, their votes are about the same question and can be pooled. Change one word of the prompt and it is a new version, with its own scale.</p>
</div>
<div class="how-block">
<h3>4 · One scale per shared test</h3>
<p>Every blind vote is a pair: A beat B, or a tie. The scale pools the pairs from every ranking that ran the test and fits a <strong>Bradley-Terry</strong> model: each model gets a strength that best explains who beat whom. Two models that never met are still placed through the models they both met: one model in common between two rankings is enough to link them. The number shown, 0 to 100, is the expected share of wins against the others on the scale.</p>
</div>
<div class="how-block">
<h3>5 · The bar is the uncertainty</h3>
<p>Each model has a <strong>95% interval</strong>: the range its score would likely fall in with other votes from other people. It comes from a bootstrap: the rankings are resampled, then the votes inside each, many times. Few votes give a wide bar. The scale is <strong>sorted by the lower end</strong> of the bar, so a model has to earn its place with evidence, not one lucky vote. ${reading}</p>
</div>
<div class="how-block">
<h3>6 · What counts, and what does not</h3>
<p>Only blind votes count. A failed, refused or timed-out attempt is a result too: it loses to every valid attempt in the same ranking. Attempts must be at least <strong>${esc(TRUST[a.options.minLevel] ?? a.options.minLevel)}</strong> (N0 declared, N1 documented, N2 reproducible, N3 verified by public CI). Models are matched by the maker’s id and the declared settings; nothing is imputed. Rankings that miss a rule are still listed, with the reason. Example data never counts in a real scale: here it is let in, labelled, only so the demo has something to show.</p>
</div>
<div class="how-block">
<h3>7 · Votes on rankings</h3>
<p>Visitors vote on the <strong>rankings</strong> themselves (▲/▼, one vote per GitHub account), not on the models: votes never change the scales.</p>
<p class="why">The point is to bring the best rankings to the top, to reward the work their creators put into them, and to help everyone find the rankings worth exploring before choosing a model.</p>
<p><strong>Trending</strong> weighs the votes of the last few days, the newest the most; <strong>Top</strong> is the share of up votes over all time, counted only once a ranking has enough votes to be sure. You see a ranking’s totals after you vote on it.</p>
</div>
</div>
<div id="data" class="data">
<h3>Data</h3>
<p><a href="data/aggregate.json">aggregate.json</a>: every scale, with intervals and counts. <a href="data/rankings.json">rankings.json</a>: the rankings read, with the SHA-256 of each version. For AI assistants: the <a href="/mcp">MCP server</a> at <code>https://airankingaggregator.com/mcp</code> (read-only, no sign-in). Generated ${date(a.generated_at)}.</p>
</div>
</section>`;
}

/** Order of Trending and Top from the last votes (lists.json, written by the API after each vote). */
export interface VoteLists {
  updated?: string;
  trending: string[];
  top: string[];
  /** A made-up order for the demo, shown while no visitor has voted. */
  example?: boolean;
}

function rankedList(a: Aggregate, name: 'trending' | 'top', order: string[]): string {
  const bySlug = new Map(a.sources.map((s) => [s.slug, s]));
  const voted = order.filter((x) => bySlug.has(x));
  // Rankings without votes follow: the most recently updated first.
  const rest = a.sources.filter((s) => !voted.includes(s.slug)).sort((x, y) => (y.generated_at ?? '').localeCompare(x.generated_at ?? '') || x.slug.localeCompare(y.slug));
  const items = [...voted.map((x) => bySlug.get(x)!), ...rest];
  return `<ol class="rlist" data-list="${name}">${items
    .map((s) => `<li data-slug="${esc(s.slug)}" id="${name}-${esc(s.slug)}">
<a class="rl-cover" href="r/${esc(s.slug)}/" tabindex="-1" aria-hidden="true">${coverHtml(s, '')}</a>
<div class="rl-body"><a class="rl-title" href="r/${esc(s.slug)}/">${esc(s.title)}</a><span class="rl-by">by ${byLink(s, '')} · ${plural(s.counts.tests, 'test')}</span>${pills(s)}</div>
${voteWidget(s)}
</li>`)
    .join('')}</ol>`;
}

export function renderHome(a: Aggregate, lists: VoteLists = { trending: [], top: [] }): string {
  const root = '';
  const scales = a.tests.filter((t) => t.rows.length).length;
  const votes = a.tests.reduce((n, t) => n + t.pairs - t.derived, 0);
  const models = new Set(a.tests.flatMap((t) => t.rows.map((r) => r.key))).size;
  const srcBySlug = new Map(a.sources.map((s) => [s.slug, s]));
  const wall = mosaic(a, 12);
  const playable = a.sources.flatMap((s) => s.tests.flatMap((t) => t.rows.flatMap((r) => (r.tile && r.tile.kind === 'play' && !r.tile.failed ? [{ ...r.tile, test: `${t.title} · ${s.title}` }] : []))));
  const watchable = takeTurns(a.sources.flatMap((s) => s.tests.flatMap((t) => t.rows.flatMap((r) => (r.tile && !r.tile.failed && isWatch(r.tile) && r.tile.src ? [{ ...r.tile, test: `${t.title} · ${s.title}` }] : [])))), 10);
  const playList = takeTurns(playable, 5);
  const band = `<div class="hero">
<div class="hero-text">
<p class="kicker">An open index of personal AI model rankings</p>
<h1>Vibe Testing Community</h1>
<p class="lede">People test AI models with their own prompts, from SVG pelicans to games you can play, and judge the results blind on their own sites with ${framework()}. This site reads those rankings, lets you vote for the best ones, and puts every model on one scale per test, with the uncertainty in view.</p>
</div>
<dl class="stats">
<div><dt>Rankings</dt><dd>${a.sources.length}</dd></div>
<div><dt>${scales === 1 ? 'Shared scale' : 'Shared scales'}</dt><dd>${scales}</dd></div>
<div><dt>Models compared</dt><dd>${models}</dd></div>
<div><dt>Blind votes on shared tests</dt><dd>${votes.toLocaleString('en-US')}</dd></div>
</dl>
</div>
${wall.length ? `<div class="wall" aria-label="Results from the rankings">${wall.map((t) => thumb(t, { caption: true, hover: true })).join('')}</div>` : ''}`;
  const scaleCards = a.tests.length
    ? a.tests
        .map((t) => {
          const top = t.rows.slice(0, 4).map((r) => r.tiles.find((x) => x.src) ?? r.tiles[0]);
          return `<article class="scale-card" aria-labelledby="t-${esc(t.slug)}">
<div class="scale-side">
<div class="quad">${(top.length ? top : t.gallery.slice(0, 4)).map((x, i) => thumb(x, { rank: top.length ? i + 1 : undefined })).join('')}</div>
<h3 id="t-${esc(t.slug)}"><a href="t/${esc(t.slug)}/">${esc(t.title)}</a></h3>
<p class="meta">${esc(CATEGORY[t.category] ?? t.category)} · ${plural(t.rankings.length, 'ranking')} · ${plural(t.pairs - t.derived, 'blind vote')}</p>
<a class="go" href="t/${esc(t.slug)}/">Full scale and every result →</a>
</div>
<div class="scale-main">
${t.rows.length ? `<p class="f-note">Sorted by the lower end of each 95% interval: a model with few votes has a wide interval and sits lower, even with a higher estimate.</p>${forest(t.rows.slice(0, 8), { label: `Top of ${t.title}` })}` : '<p class="meta">No ranking is on this scale yet.</p>'}
${t.rows.length > 8 ? `<p class="meta">and ${t.rows.length - 8} more on the full scale.</p>` : ''}
${apartHtml(t, root, srcBySlug)}
</div>
</article>`;
        })
        .join('\n')
    : '<p class="meta">No ranking uses a registry test yet.</p>';
  const noVotes = !lists.trending.length && !lists.top.length;
  const body = `<section id="rankings" class="in sect" aria-labelledby="r-h">
<div class="sect-head"><h2 id="r-h">Rankings</h2><p>Vote for the rankings worth a visit: original tests, real effort, results you can try. Votes rank the rankings, never the models.</p></div>
<p id="vote-bar" class="vote-bar" hidden><a href="/api/login.php">Sign in with GitHub</a> to vote. One vote per account and ranking; you see the totals once you have voted.</p>
<p class="vote-soon">${lists.example ? '<span class="pill pill-sample">Example votes</span> Voting by visitors opens soon. Until then both lists show a made-up order, to show how they differ: Trending follows the votes of the last few days, Top the share of up votes over all time.' : 'Voting by visitors opens soon. Until then both lists show the most recently updated rankings first.'}</p>
${lists.example ? '<p class="meta votes-none"><span class="pill pill-sample">Example votes</span> Until visitors vote, both lists show a made-up order, to show how they differ: Trending follows the votes of the last few days, Top the share of up votes over all time.</p>' : noVotes ? '<p class="meta votes-none">No votes yet: both lists show the most recently updated rankings first.</p>' : ''}
<div class="lists">
<div class="list-col"><h3>Trending <small>votes of the last 7 days, newest count most</small></h3>${rankedList(a, 'trending', lists.trending)}</div>
<div class="list-col"><h3>Top <small>share of up votes, sure enough to count</small></h3>${rankedList(a, 'top', lists.top)}</div>
</div>
</section>
${playable.length ? `<section id="play" class="in sect" aria-labelledby="p-h">
<div class="sect-head"><h2 id="p-h">Play</h2><p>Games and apps the models wrote, one per test. Each opens in its ranking, next to the other models’ versions, where you can play it.</p></div>
<div class="play-grid">${playList.map((t) => thumb(t, { caption: true, open: true })).join('')}</div>
</section>` : ''}
${watchable.length ? `<section id="watch" class="in sect" aria-labelledby="w-h">
<div class="sect-head"><h2 id="w-h">Watch</h2><p>Results that move: scenes and games recorded as videos. Each opens in its ranking, next to the other models’ videos of the same prompt.</p></div>
<div class="play-grid watch-grid">${watchable.map((t) => thumb(t, { caption: true, open: true })).join('')}</div>
</section>` : ''}
<section id="scales" class="in sect" aria-labelledby="s-h">
<div class="sect-head"><h2 id="s-h">Scales</h2><p>One per registry test: the same prompt for everyone, judged blind.</p></div>
${scaleCards}
</section>
<section id="creators" class="in sect" aria-labelledby="a-h">
<div class="sect-head"><h2 id="a-h">Rankings creators</h2><p>The people who run the tests, and every ranking of theirs this site reads. Each one has a page.</p></div>
${creators(a).map((c) => creatorBlock(c, root)).join('\n') || '<p class="meta">No rankings yet.</p>'}
</section>
${joinHtml(root)}
${methodHtml(a)}`;
  return page({ root, title: `${SITE.name} · Vibe Testing Community`, description: 'An open index of personal AI model rankings: vote for the best, play the games, and compare models on one scale per test, with intervals.', path: '', sample: a.example_data, band, ld: { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE.name, alternateName: 'Vibe Testing Community', url: SITE.url, description: 'An open index of personal AI model rankings, compared on one scale per test.' } }, body);
}

function creatorStats(c: Creator): string {
  const tests = c.sources.reduce((n, s) => n + s.counts.tests, 0);
  const models = new Set(c.sources.flatMap((s) => s.tests.flatMap((t) => t.rows.map((r) => r.tile?.key).filter(Boolean)))).size;
  return `${plural(c.sources.length, 'ranking')} · ${plural(tests, 'test')} · ${plural(models, 'model')}`;
}

function avatar(c: Creator): string {
  // "@user1.demo" → "U1", "Jane Doe" → "JD", "simonw" → "SI".
  const name = c.label.replace(/^@/, '').split('.')[0]!;
  const words = name.split(/[\s_-]+/).filter(Boolean);
  const ini = (words.length > 1 ? words[0]![0]! + words[1]![0]! : name[0]! + (/\d/.exec(name)?.[0] ?? name[1] ?? '')).toUpperCase();
  return `<span class="avatar" aria-hidden="true" style="--h:${[...c.slug].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 0)}">${esc(ini)}</span>`;
}

function creatorBlock(c: Creator, root: string): string {
  return `<div class="creator">
<div class="creator-head">${avatar(c)}<div><h3><a href="${root}c/${esc(c.slug)}/">${esc(c.label)}</a></h3><p class="meta">${creatorStats(c)}${c.sources.every((s) => s.example) ? ' · <span class="pill pill-sample">Demo creator</span>' : ''}</p></div><a class="go" href="${root}c/${esc(c.slug)}/">Creator page →</a></div>
<div class="src-grid">${c.sources.map((s) => sourceCard(s, root)).join('\n')}</div>
</div>`;
}

function joinHtml(root: string): string {
  return `<section id="join" class="in sect join" aria-labelledby="j-h">
<div class="sect-head"><h2 id="j-h">Join the Community</h2><p>Two ways in: vote on the rankings, or publish your own (free, nothing to install).</p></div>
<div class="join-grid">
<div><h3>Vote</h3><p>Sign in with GitHub and vote the rankings up or down: original tests, real effort, results you can try. Votes rank the rankings, never the models.</p><a class="go" href="${root}#rankings">See Trending and Top →</a></div>
<div><h3>Publish your own ranking</h3><p>Run your vibe tests, judge the results blind on your own site with my-ai-leaderboard, and add it here: your models join the shared scales and you get a creator page.</p><a class="go" href="https://github.com/manuelpaulo/my-ai-leaderboard-template" rel="noopener">Start from the template, in your browser →</a> <a class="go" href="${root}submit/">Submit your ranking →</a> <a class="go" href="${SITE.framework}#get-started" rel="noopener">How it works →</a></div>
</div>
</section>`;
}

export function renderCreator(a: Aggregate, c: Creator): string {
  const root = '../../';
  const demo = c.sources.every((s) => s.example);
  const band = `<div class="page-head creator-page">
<p class="crumbs"><a href="${root}#creators">Rankings creators</a> / ${esc(c.label)}</p>
<div class="creator-head big">${avatar(c)}<div><h1>${esc(c.label)}</h1><p class="lede">${creatorStats(c)}${demo ? ' · a made-up creator of the demo' : ''}${!demo && c.url ? ` · <a href="${esc(c.url)}" rel="noopener">profile ↗</a>` : ''}</p></div></div>
</div>`;
  const tiles = c.sources.flatMap(sourceTiles);
  const seen = new Set<string>();
  const wall = takeTurns(tiles.filter((t) => (seen.has(`${t.key}|${t.test}`) ? false : (seen.add(`${t.key}|${t.test}`), true))), 10);
  const body = `<section class="in sect" aria-labelledby="cr-h">
<div class="sect-head"><h2 id="cr-h">Rankings</h2><p>Every ranking of ${esc(c.label)} this site reads. Vote for the ones worth a visit.</p></div>
<p id="vote-bar" class="vote-bar" hidden><a href="/api/login.php">Sign in with GitHub</a> to vote. One vote per account and ranking.</p>
<div class="src-grid">${c.sources.map((s) => sourceCard(s, root)).join('\n')}</div>
</section>
${wall.length ? `<section class="in sect" aria-labelledby="cw-h">
<div class="sect-head"><h2 id="cw-h">Results</h2><p>A few of the results in these rankings.</p></div>
<div class="play-grid">${wall.map((t) => thumb(t, { caption: true, open: true })).join('')}</div>
</section>` : ''}`;
  return page({ root, title: `${c.label} · ${SITE.name}`, description: `AI model rankings by ${c.label}: ${creatorStats(c)}.`, path: `c/${c.slug}/`, sample: a.example_data || demo, band }, body);
}

export function renderTest(a: Aggregate, t: TestAgg): string {
  const root = '../../';
  const srcBySlug = new Map(a.sources.map((s) => [s.slug, s]));
  const band = `<div class="page-head">
<p class="crumbs"><a href="${root}#scales">Scales</a> / ${esc(CATEGORY[t.category] ?? t.category)}</p>
<h1>${esc(t.title)}</h1>
<p class="lede">${plural(t.rankings.length, 'ranking')} · ${plural(t.pairs - t.derived, 'blind vote')}${t.derived ? ` · ${plural(t.derived, 'loss', 'losses')} from failed attempts` : ''} · <code>${esc(t.key)}</code> · ${esc(t.criterion.replace(/^canon\//, ''))}</p>
</div>`;
  const byRanking = new Map<string, Tile[]>();
  for (const g of t.gallery) (byRanking.get(g.ranking) ?? byRanking.set(g.ranking, []).get(g.ranking)!).push(g);
  const body = `<section class="in sect" aria-labelledby="sc-h">
<div class="sect-head"><h2 id="sc-h">The scale</h2><p>Estimated strength (expected win rate against the others, 0–100) and its 95% interval. Sorted by the lower end of the interval.</p></div>
<div class="panel">${t.rows.length ? forest(t.rows, { label: `Scale for ${t.title}`, seen: true }) : '<p class="meta">No ranking is on this scale yet.</p>'}
${apartHtml(t, root, srcBySlug)}</div>
</section>
<section class="in sect" aria-labelledby="g-h">
<div class="sect-head"><h2 id="g-h">Every result</h2><p>The attempt that counts for each model, ranking by ranking.</p></div>
${[...byRanking.entries()]
  .map(([slug, tiles]) => {
    const s = srcBySlug.get(slug);
    return `<div class="strip-row"><div class="strip-who"><a href="${root}r/${esc(slug)}/">${esc(s?.title ?? slug)}</a><span>by ${esc(s?.author.label ?? '')}</span>${s ? pills(s) : ''}</div><div class="strip">${tiles.map((x) => thumb({ ...x, test: x.kind === 'video' ? 'video' : '' }, { caption: true })).join('')}</div></div>`;
  })
  .join('\n')}
</section>`;
  return page({ root, title: `${t.title} · ${SITE.name}`, description: `${t.title}: AI models compared across ${plural(t.rankings.length, 'personal ranking')}, judged blind.`, path: `t/${t.slug}/`, sample: a.example_data, band }, body);
}

export function renderSource(a: Aggregate, s: SourceView): string {
  const root = '../../';
  const testSlugs = new Map(a.tests.map((t) => [t.key, t.slug]));
  const band = `<div class="page-head">
<p class="crumbs"><a href="${root}#creators">Rankings creators</a> / ${byLink(s, root)}</p>
<h1>${esc(s.title)}</h1>
<p class="lede">by ${byLink(s, root)} ${pills(s)}</p>
<div class="head-vote" id="vote">${voteWidget(s)}</div>
<p class="report-link"><a href="${root}report/?r=${encodeURIComponent(s.slug)}">Report this ranking</a></p>
</div>`;
  const tests = s.tests
    .map((t) => {
      const link = t.canonical && testSlugs.has(t.canonical) ? `<a class="go" href="${root}t/${esc(testSlugs.get(t.canonical)!)}/">On the shared scale →</a>` : '<span class="meta">Own test: not compared across rankings</span>';
      return `<div class="strip-row"><div class="strip-who"><strong>${esc(t.title)}</strong><span>${esc(CATEGORY[t.category] ?? t.category)}</span>${link}</div><div class="strip">${t.rows
        .map((r) => thumb(r.tile ? { ...r.tile, test: r.ok ? `score ${Math.round(r.score)}` : r.status } : undefined, { caption: true, rank: r.rank }))
        .join('')}</div></div>`;
    })
    .join('\n');
  const body = `<p id="vote-bar" class="in vote-bar" hidden><a href="/api/login.php">Sign in with GitHub</a> to vote on this ranking.</p>
<section class="in sect src-detail" aria-label="About this ranking">
<a class="cover big" href="${esc(s.url)}" rel="noopener">${coverHtml(s, `Preview picture of ${s.title}`)}</a>
<div class="facts">
<p class="status"><strong>${esc(statusLine(s, a.options.minLevel))}.</strong></p>
${s.problems.length ? `<ul class="problems">${s.problems.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
<dl>
<div><dt>Site</dt><dd><a href="${esc(s.url)}" rel="noopener">${esc(s.url.replace(/^https?:\/\//, ''))} ↗</a></dd></div>
<div><dt>Author</dt><dd>${esc(s.author.how)}</dd></div>
<div><dt>Updated by the author</dt><dd>${date(s.generated_at)}</dd></div>
<div><dt>Read by this site</dt><dd>${date(s.fetched_at)}</dd></div>
<div><dt>Version read</dt><dd><code>${esc(s.sha256.slice(0, 16))}…</code></dd></div>
<div><dt>Data license</dt><dd>${esc(s.license ?? 'none: listed, no copy kept')}</dd></div>
<div><dt>Contents</dt><dd>${plural(s.counts.contenders, 'model')} · ${plural(s.counts.attempts, 'attempt')} · ${plural(s.counts.judgments, 'vote')}</dd></div>
</dl>
</div>
</section>
<section class="in sect" aria-labelledby="rt-h">
<div class="sect-head"><h2 id="rt-h">Its tests</h2><p>Results as published by the author, in the author’s order and on the ranking’s own scale.</p></div>
${tests}
</section>`;
  return page({ root, title: `${s.title} · ${SITE.name}`, description: `${s.title}, a personal AI model ranking by ${s.author.label}.`, path: `r/${s.slug}/`, sample: a.example_data || s.example, band, ...(s.og ? { image: absUrl(s.og), imageAlt: `${s.title}, by ${s.author.label}` } : {}) }, body);
}

/** The link-preview picture (1200×630), rendered by Chrome from this page in the build folder. */
export function ogHtml(a: Aggregate): string {
  const local = (u: string) => (u.startsWith('/') ? u.slice(1) : u);
  const tiles = mosaic(a, 8);
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:SG;font-weight:700;src:url(assets/fonts/space-grotesk-700.woff2) format("woff2")}
@font-face{font-family:In;font-weight:500;src:url(assets/fonts/inter-500.woff2) format("woff2")}
html,body{margin:0;width:1200px;height:630px;overflow:hidden;background:#0B0D12;color:#F3F4F6;font-family:In,sans-serif}
.w{position:absolute;inset:0;padding:56px 64px;display:grid;grid-template-columns:520px 1fr;gap:40px;border-bottom:10px solid #C6F432;box-sizing:border-box}
.b{display:flex;align-items:center;gap:14px;font:700 26px SG,sans-serif}
h1{font:700 68px/1 SG,sans-serif;letter-spacing:-.03em;margin:44px 0 22px}
p{font-size:24px;line-height:1.35;color:#A9AEB8;margin:0}
.g{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;align-content:center}
.g div{aspect-ratio:16/10;background:#fff;overflow:hidden}
.g img{width:100%;height:100%;object-fit:cover;display:block}
</style></head><body><div class="w"><div><div class="b">${LOGO.replace('var(--lime)', '#C6F432').replace(/currentColor/g, '#F3F4F6')}<span>${SITE.name}</span></div>
<h1>Vibe Testing Community</h1><p>Personal AI model rankings, judged blind. Vote for the best, play the games, compare the models.</p></div>
<div class="g">${tiles.slice(0, 6).map((t) => `<div><img src="${esc(local(t.src))}" alt=""></div>`).join('')}</div></div></body></html>`;
}
