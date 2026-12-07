// ai-ranking-aggregator CLI.
//   fetch  read ranking.json from every registry URL (copies in cache/)
//   build  aggregate the cached rankings into a static site (dist/)
//   all    fetch, then build
// Flags: --registry <file> --cache <dir> --out <dir> --min-level N0|N1|N2|N3
//        --include-examples (preview: template rankings enter the scales,
//        and every page says "Example data") --json
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { readRegistry, fetchAll, entrySlug, type RegistryEntry } from './fetch.ts';
import { aggregate, type AggOptions, type Aggregate, type Tile } from './aggregate.ts';
import { renderHome, renderTest, renderSource, renderCreator, creators, ASSET, FAVICON_SVG, ogHtml, type VoteLists } from './render.ts';
import type { Source } from './types.ts';
import { firstSeen, renderFeed, renderSitemap } from './feed.ts';
import { renderSubmit, renderReport, renderRules, renderPrivacy, render404 } from './pages.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const { values: v, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    registry: { type: 'string', default: join(ROOT, 'registry/rankings.json') },
    cache: { type: 'string', default: join(ROOT, 'cache') },
    out: { type: 'string', default: join(ROOT, 'dist') },
    'min-level': { type: 'string', default: 'N1' },
    'include-examples': { type: 'boolean', default: false },
    json: { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h' },
  },
});

const say = (text: string, data: unknown) => process.stdout.write(v.json ? JSON.stringify(data, null, 2) + '\n' : text + '\n');

/** The registry, plus rankings people submitted on the site (community/listed.json in --out), minus those a moderator hid. */
function entries(registryFile: string, withExamples: boolean): RegistryEntry[] {
  const dir = dirname(resolve(registryFile));
  const read = <T>(name: string, empty: T): T => {
    const f = join(resolve(v.out!), 'community', name);
    try { return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as T) : empty; } catch { return empty; }
  };
  const listed = read<{ rankings?: Array<{ url: string; added?: string }> }>('listed.json', {}).rankings ?? [];
  const hidden = new Set(read<{ hidden?: string[] }>('moderation.json', {}).hidden ?? []);
  const all = [...readRegistry(registryFile, withExamples), ...listed.filter((x) => /^https:\/\//.test(x.url)).map((x) => ({ url: x.url, added: x.added }))];
  const seen = new Set<string>();
  return all.filter((e) => {
    const slug = entrySlug(e, dir);
    if (hidden.has(slug) || seen.has(slug)) return false;
    seen.add(slug);
    return true;
  });
}

function loadSources(registryFile: string, cache: string, withExamples: boolean): Array<{ source: Source; entry: RegistryEntry }> {
  const dir = dirname(resolve(registryFile));
  return entries(registryFile, withExamples)
    .map((entry) => ({ entry, file: join(cache, 'sources', `${entrySlug(entry, dir)}.json`) }))
    .filter((x) => existsSync(x.file))
    .map((x) => ({ entry: x.entry, source: JSON.parse(readFileSync(x.file, 'utf8')) as Source }));
}

/** Every result picture the pages show. */
function allTiles(a: Aggregate): Tile[] {
  return [...a.tests.flatMap((t) => t.gallery), ...a.sources.flatMap((s) => s.tests.flatMap((t) => t.rows.flatMap((r) => (r.tile ? [r.tile] : []))))];
}

/** Results of rankings read from local folders (previews and tests) are copied, since a web page cannot show file: URLs. */
function localize(a: Aggregate, out: string): void {
  const copy = (u: string, slug: string): string => {
    if (!u.startsWith('file:')) return u;
    const file = fileURLToPath(u);
    if (!existsSync(file)) return '';
    const rel = join('_local', slug, String(Math.abs(hash(file))) + '-' + file.split('/').pop());
    mkdirSync(dirname(join(out, rel)), { recursive: true });
    copyFileSync(file, join(out, rel));
    return `/${rel}`;
  };
  for (const g of allTiles(a)) {
    g.src = copy(g.src, g.ranking);
    if (g.video) g.video = copy(g.video, g.ranking);
  }
  for (const s of a.sources) if (s.og) s.og = copy(s.og, s.slug);
}

/** Everything the build writes, relative to --out. */
// votes/ (lists written by the API) and the private folder are never touched by a build.
export const MANAGED = ['index.html', 'assets', 'data', 't', 'r', '_local', 'examples', 'api', 'c', 'mcp', '.htaccess', 'feed.xml', 'sitemap.xml', 'submit', 'report', 'rules', 'privacy', '404.html'];
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);

function build(opts: AggOptions): Aggregate {
  const dir = dirname(resolve(v.registry!));
  const loaded = loadSources(v.registry!, v.cache!, opts.includeExamples);
  // Examples published by this site: read from their folder, shown at /<serve_at>.
  const hosted = loaded.filter((x) => x.entry.serve_at);
  const PLACEHOLDER = 'https://hosted.invalid/';
  for (const x of hosted) {
    x.source.url = PLACEHOLDER + x.entry.serve_at!.replace(/^\/|\/?$/g, '') + '/';
    if (x.source.og) x.source.og = x.source.url + 'og.png';
  }
  const a = aggregate(loaded.map((x) => x.source), opts);
  const fix = (u: string) => (u.startsWith(PLACEHOLDER) ? '/' + u.slice(PLACEHOLDER.length) : u);
  for (const s of a.sources) {
    s.url = fix(s.url);
    if (s.og) s.og = fix(s.og);
  }
  for (const g of allTiles(a)) {
    g.src = fix(g.src);
    g.href = fix(g.href);
    if (g.video) g.video = fix(g.video);
    g.page = fix(g.page);
  }

  // Build in a staging folder, then swap each path in: the live site is never half-written.
  const out = resolve(v.out!);
  const stage = join(out, `.staging-${process.pid}`);
  rmSync(stage, { recursive: true, force: true });
  mkdirSync(join(stage, 'assets'), { recursive: true });
  localize(a, stage);
  for (const x of hosted) cpSync(resolve(dir, x.entry.url), join(stage, x.entry.serve_at!), { recursive: true });
  cpSync(join(ROOT, 'src/site.css'), join(stage, 'assets/site.css'));
  cpSync(join(ROOT, 'src/votes.js'), join(stage, 'assets/votes.js'));
  cpSync(join(ROOT, 'src/community.js'), join(stage, 'assets/community.js'));
  writeFileSync(join(stage, 'assets/favicon.svg'), FAVICON_SVG);
  // The voting API (PHP). Its settings and database live outside the web root.
  mkdirSync(join(stage, 'api'), { recursive: true });
  for (const f of readdirSync(join(ROOT, 'src/api'))) if (f.endsWith('.php')) cpSync(join(ROOT, 'src/api', f), join(stage, 'api', f));
  cpSync(join(ROOT, 'src/root.htaccess'), join(stage, '.htaccess'));
  cpSync(join(ROOT, 'assets/fonts'), join(stage, 'assets/fonts'), { recursive: true });
  cpSync(join(ROOT, 'assets/icons'), join(stage, 'assets/icons'), { recursive: true });
  ASSET.v = (hash(readFileSync(join(ROOT, 'src/site.css'), 'utf8') + readFileSync(join(ROOT, 'src/votes.js'), 'utf8') + readFileSync(join(ROOT, 'src/community.js'), 'utf8')) >>> 0).toString(36);
  let lists = readLists(out);
  // The demo: a made-up order (labelled) while nobody has voted, so Trending and Top differ.
  if (opts.includeExamples && !lists.trending.length && !lists.top.length) {
    const ex = (JSON.parse(readFileSync(resolve(v.registry!), 'utf8')) as { example_votes?: { trending?: string[]; top?: string[] } }).example_votes;
    if (ex?.trending?.length || ex?.top?.length) lists = { trending: ex.trending ?? [], top: ex.top ?? [], example: true };
  }
  writeFileSync(join(stage, 'index.html'), renderHome(a, lists));
  for (const [dir, html] of [['submit', renderSubmit(a)], ['report', renderReport(a)], ['rules', renderRules()], ['privacy', renderPrivacy()]] as const) {
    mkdirSync(join(stage, dir), { recursive: true });
    writeFileSync(join(stage, dir, 'index.html'), html);
  }
  writeFileSync(join(stage, '404.html'), render404());
  for (const t of a.tests) {
    mkdirSync(join(stage, 't', t.slug), { recursive: true });
    writeFileSync(join(stage, 't', t.slug, 'index.html'), renderTest(a, t));
  }
  for (const s of a.sources) {
    mkdirSync(join(stage, 'r', s.slug), { recursive: true });
    writeFileSync(join(stage, 'r', s.slug, 'index.html'), renderSource(a, s));
  }
  for (const c of creators(a)) {
    mkdirSync(join(stage, 'c', c.slug), { recursive: true });
    writeFileSync(join(stage, 'c', c.slug, 'index.html'), renderCreator(a, c));
  }
  mkdirSync(join(stage, 'data'), { recursive: true });
  const publicA = { ...a, tests: a.tests.map((t) => ({ ...t, gallery: t.gallery.map((g) => ({ ...g, src: g.src.includes('_local/') ? '' : g.src })), rows: t.rows.map((r) => ({ ...r, tiles: undefined })) })) };
  writeFileSync(join(stage, 'data/aggregate.json'), JSON.stringify(publicA, null, 2) + '\n');
  writeFileSync(join(stage, 'data/rankings.json'), JSON.stringify(a.sources.map((s) => ({ slug: s.slug, url: s.url, title: s.title, sha256: s.sha256, fetched_at: s.fetched_at, example_data: s.example, in_scale: s.inScale, owners: s.owners })), null, 2) + '\n');
  renderOgImage(a, stage);
  // Feed of new rankings and sitemap. First-seen dates are kept between builds (cache/, or AGG_STATE_DIR).
  const stateDir = process.env.AGG_STATE_DIR ?? join(ROOT, 'cache');
  const seenFile = join(stateDir, 'first-seen.json');
  const seen = firstSeen(a, existsSync(seenFile) ? JSON.parse(readFileSync(seenFile, 'utf8')) : {}, new Date().toISOString());
  mkdirSync(stateDir, { recursive: true });
  writeFileSync(seenFile, JSON.stringify(seen, null, 2) + '\n');
  writeFileSync(join(stage, 'feed.xml'), renderFeed(a, seen));
  writeFileSync(join(stage, 'sitemap.xml'), renderSitemap(a, hosted.map((x) => x.entry.serve_at!)));
  // Swap: only the paths this build manages; other files in --out are left alone.
  for (const managed of MANAGED) {
    const from = join(stage, managed);
    rmSync(join(out, managed), { recursive: true, force: true });
    if (existsSync(from)) renameSync(from, join(out, managed));
  }
  rmSync(stage, { recursive: true, force: true });
  return a;
}

/** Trending and Top order, as the voting API last wrote it. */
function readLists(out: string): VoteLists {
  try {
    const l = JSON.parse(readFileSync(join(out, 'votes/lists.json'), 'utf8')) as Partial<VoteLists>;
    const ok = (x: unknown): string[] => (Array.isArray(x) ? x.filter((y): y is string => typeof y === 'string') : []);
    return { updated: l.updated, trending: ok(l.trending), top: ok(l.top) };
  } catch {
    return { trending: [], top: [] };
  }
}

/** og.png for link previews, with a local Chrome (CHROME_PATH); skipped without one. */
function renderOgImage(a: Aggregate, stage: string): void {
  const chrome = process.env.CHROME_PATH;
  if (!chrome || !existsSync(chrome)) {
    process.stderr.write('warning: no CHROME_PATH, so assets/og.png (the link preview picture) was not made\n');
    return;
  }
  const html = join(stage, 'og.html');
  writeFileSync(html, ogHtml(a));
  try {
    execFileSync(chrome, ['--headless', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=1200,630', '--virtual-time-budget=4000', `--screenshot=${join(stage, 'assets/og.png')}`, pathToFileURL(html).href], { stdio: 'ignore', timeout: 60_000 });
  } catch {
    process.stderr.write('warning: Chrome could not make assets/og.png\n');
  } finally {
    rmSync(html, { force: true });
  }
}

async function main(): Promise<number> {
  const cmd = positionals[0];
  if (v.help || !cmd || !['fetch', 'build', 'all'].includes(cmd)) {
    process.stdout.write('Usage: node src/cli.ts fetch|build|all [--registry file] [--cache dir] [--out dir] [--min-level N1] [--include-examples] [--json]\n');
    return cmd && !v.help ? 2 : 0;
  }
  const level = v['min-level']!;
  if (!['N0', 'N1', 'N2', 'N3'].includes(level)) {
    process.stderr.write(`--min-level must be N0, N1, N2 or N3\n`);
    return 2;
  }
  if (cmd === 'fetch' || cmd === 'all') {
    const r = await fetchAll(entries(v.registry!, !!v['include-examples']), resolve(v.cache!), dirname(resolve(v.registry!)));
    say(r.map((x) => `${x.status.padEnd(9)} ${x.url}${x.error ? `  (${x.error})` : ''}`).join('\n') || 'registry is empty', { fetched: r });
    if (cmd === 'fetch') return r.some((x) => x.status === 'error') ? 1 : 0;
  }
  const a = build({ minLevel: level as AggOptions['minLevel'], includeExamples: !!v['include-examples'] });
  say(
    `Built ${resolve(v.out!)}: ${a.sources.length} ranking(s), ${a.tests.length} test(s)${a.example_data ? ' (example data)' : ''}\n${a.tests.map((t) => `  ${t.key}: ${t.rows.length} on the scale${t.apart.length ? `, ${t.apart.length} group(s) apart` : ''}`).join('\n')}`,
    { ok: true, out: resolve(v.out!), rankings: a.sources.length, tests: a.tests.map((t) => ({ key: t.key, rows: t.rows.length, apart: t.apart.length })) },
  );
  return 0;
}

main().then((c) => process.exit(c), (e) => {
  process.stderr.write(`error: ${(e as Error).message}\n`);
  process.exit(3);
});
