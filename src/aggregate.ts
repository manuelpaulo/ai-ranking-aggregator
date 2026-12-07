// From published rankings to one scale per registry test.
//
// What enters a scale (and why the rest is only listed):
// - the test is a registry test (`use: canon/...`) and the criterion maps to a
//   registry criterion (`maps_to: canon/...`): local tests and criteria mean
//   different things in different rankings;
// - the vote is blind and comes from a person or a declared judge, never
//   template example votes (`sample:`);
// - both attempts have evidence level N1 or higher by default ("N0 · Declared"
//   is listed but kept out of the scale, as in the spec);
// - a failed attempt (failed, refused, timeout…) loses to every valid attempt
//   of the same ranking and test, as it does on the ranking's own page.
// Contenders are the model id (the maker's models.dev id) plus the effort
// setting when declared. Only contenders linked by comparisons share a scale:
// groups with no contender in common are shown apart, never put on one scale.
import type { RankingJson, Source, Artifact } from './types.ts';
import { checkRanking, levelRank } from './check.ts';
import { estimate, components, type Pair } from './stats.ts';

export interface AggOptions {
  minLevel: 'N0' | 'N1' | 'N2' | 'N3';
  includeExamples: boolean;
}

export interface Tile {
  /** Model key (model id + effort). */
  key: string;
  test: string;
  src: string;
  alt: string;
  name: string;
  /** play: a game or app that runs at href, opened in a new tab. */
  kind: 'image' | 'video' | 'link' | 'play';
  /** For links: x, youtube, reddit… */
  platform?: string;
  /** For videos: the video file itself (src is its poster). */
  video?: string;
  /** The result in its context: the test on the ranking's own page. */
  page: string;
  href: string;
  ranking: string;
  author: string;
  failed?: string;
}

export interface ScaleRow {
  rank: number;
  key: string;
  name: string;
  model: string;
  score: number;
  lo: number;
  hi: number;
  n: number;
  rankings: number;
  /** One result per ranking that tested the model. */
  tiles: Tile[];
}

export interface TestAgg {
  key: string;
  slug: string;
  title: string;
  category: string;
  criterion: string;
  credit?: string;
  rankings: string[];
  pairs: number;
  derived: number;
  rows: ScaleRow[];
  apart: Array<{ names: string[]; rankings: string[] }>;
  gallery: Tile[];
}

export interface SourceView {
  slug: string;
  url: string;
  title: string;
  author: { label: string; url?: string; confirmed: boolean; how: string };
  /** GitHub accounts that own the ranking (declared, or the github.io host): they cannot vote on it. */
  owners: string[];
  trust: string;
  example: boolean;
  generated_at?: string;
  fetched_at: string;
  sha256: string;
  og?: string;
  license?: string;
  problems: string[];
  inScale: boolean;
  pairsUsed: number;
  excluded: Record<string, number>;
  tests: Array<{ id: string; title: string; canonical?: string; category: string; rows: Array<{ rank: number; name: string; model: string; score: number; lo: number; hi: number; ok: boolean; status: string; tile?: Tile }> }>;
  counts: { contenders: number; tests: number; attempts: number; judgments: number; playable: number };
}

export interface Aggregate {
  spec: 'aggregate/0.1';
  generated_at: string;
  options: AggOptions;
  example_data: boolean;
  sources: SourceView[];
  tests: TestAgg[];
}

const FAILED = new Set(['failed', 'refused', 'timeout', 'invalid', 'truncated']);
export const REASONS: Record<string, string> = {
  example: 'example data from a template',
  sample_judge: 'made-up example votes',
  not_blind: 'votes with names visible',
  local_test: 'own tests (not in the registry)',
  local_criterion: 'criteria not mapped to the registry',
  low_evidence: 'attempts below the evidence level',
  problems: 'the ranking has problems',
  not_linked: 'its models share no comparison with the others yet',
};

function authorOf(r: RankingJson): { label: string; url?: string } {
  const a = r.author ?? {};
  if (a.x) return { label: a.name ?? `@${a.x.replace(/^@/, '')}`, url: `https://x.com/${a.x.replace(/^@/, '')}` };
  if (a.github) return { label: a.name ?? a.github, url: `https://github.com/${a.github}` };
  if (a.bluesky) return { label: a.name ?? `@${a.bluesky}`, url: `https://bsky.app/profile/${a.bluesky}` };
  return { label: a.name ?? 'anonymous', url: a.url };
}

export const testSlug = (key: string) => key.replace(/^canon\//, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase();

function contenderKey(c: RankingJson['contenders'][number]): { key: string; label: string } {
  const effort = typeof c.settings?.effort === 'string' ? c.settings.effort : undefined;
  return { key: effort ? `${c.model}@effort=${effort}` : c.model, label: effort ? `effort ${effort}` : '' };
}

function tileOf(a: Artifact | undefined, base: string): { src: string; kind: Tile['kind']; href?: string; platform?: string; video?: string } | null {
  if (!a) return null;
  const abs = (u?: string) => (u ? new URL(u, base).href : '');
  if (a.type === 'link') return { src: abs(a.preview?.url), kind: a.playable && /^https:/.test(a.url) ? 'play' : 'link', href: a.url, platform: a.platform };
  if (a.type === 'video') return { src: a.poster ? abs(a.url?.replace(/[^/]+$/, encodeURIComponent(a.poster))) : '', kind: 'video', video: abs(a.url) };
  return { src: abs(a.url), kind: 'image' };
}

export function aggregate(sources: Source[], o: AggOptions, now = new Date()): Aggregate {
  const views: SourceView[] = [];
  // Per registry test × criterion: contender index and pairs.
  interface Bucket { key: string; criterion: string; title: string; category: string; idx: Map<string, number>; names: Map<string, Map<string, number>>; models: string[]; pairs: Pair[]; derived: number; rankings: Set<string>; inRankings: Map<number, Set<string>>; gallery: Tile[] }
  const buckets = new Map<string, Bucket>();
  const bucket = (key: string, criterion: string, title: string, category: string) => {
    const k = `${key}|${criterion}`;
    let b = buckets.get(k);
    if (!b) buckets.set(k, (b = { key, criterion, title, category, idx: new Map(), names: new Map(), models: [], pairs: [], derived: 0, rankings: new Set(), inRankings: new Map(), gallery: [] }));
    return b;
  };

  sources.forEach((src, sIdx) => {
    const r = src.ranking;
    const check = checkRanking(r, src.url);
    const author = authorOf(r);
    const excluded: Record<string, number> = {};
    const skip = (why: string, n = 1) => (excluded[why] = (excluded[why] ?? 0) + n);
    const view: SourceView = {
      slug: src.slug, url: src.url, title: r.title || src.url, author: { ...author, ...(r.example_data ? { url: undefined } : {}), ...check.author }, owners: [...new Set([r.author?.github, /^https:\/\/([a-z0-9-]+)\.github\.io\//i.exec(src.url)?.[1]].filter((x): x is string => !!x).map((x) => x.toLowerCase()))], trust: r.trust_level ?? 'N0', example: !!r.example_data,
      generated_at: r.generated_at, fetched_at: src.fetched_at, sha256: src.sha256, ...(src.og ? { og: src.og } : {}), license: r.license?.data, problems: check.problems, inScale: false, pairsUsed: 0, excluded,
      tests: [], counts: { contenders: r.contenders?.length ?? 0, tests: r.tests?.length ?? 0, attempts: r.runs?.length ?? 0, judgments: r.judgments?.length ?? 0, playable: (r.runs ?? []).filter((x) => x.status === 'ok' && x.artifacts.some((a) => a.type === 'link' && a.playable && /^https:/.test(a.url))).length },
    };
    views.push(view);
    if (check.problems.length && check.problems.some((p) => !p.startsWith('no data license'))) {
      skip('problems', r.judgments?.length ?? 0);
      return;
    }
    const contenders = new Map(r.contenders.map((c) => [c.id, c]));
    const runOf = new Map(r.runs.map((x) => [`${x.test}|${x.contender}#${x.attempt}`, x]));
    const criterionMap = new Map(r.criteria.map((c) => [c.id, c.maps_to]));
    const exampleSource = !!r.example_data && !o.includeExamples;

    // Where a test sits on the ranking's own page: my-ai-leaderboard shows exactly two
    // contenders as a battle (bt-<test>), otherwise a gallery per test (gallery-h-<test>).
    const anchor = (r.contenders?.length ?? 0) === 2 ? 'bt-' : 'gallery-h-';
    const tileFor = (t: { id: string; title: string }, row: { contender: string; attempt: number }): Tile | null => {
      const run = runOf.get(`${t.id}|${row.contender}#${row.attempt}`);
      const c = contenders.get(row.contender);
      if (!run || !c) return null;
      const tile = FAILED.has(run.status) ? null : tileOf(run.artifacts[0], src.url);
      return { key: contenderKey(c).key, test: t.title, src: tile?.src ?? '', alt: (run.artifacts[0] as { alt?: string } | undefined)?.alt ?? `${t.title}, by ${c.name ?? c.id}`, name: c.name ?? c.id, kind: tile?.kind ?? 'image', ...(tile?.platform ? { platform: tile.platform } : {}), ...(tile?.video ? { video: tile.video } : {}), href: tile?.href ?? src.url, page: `${src.url}#${anchor}${encodeURIComponent(t.id)}`, ranking: src.slug, author: author.label, ...(FAILED.has(run.status) ? { failed: run.status } : {}) };
    };
    for (const t of r.tests) {
      const res = r.results.find((x) => x.test === t.id);
      const crit = res ? criterionMap.get(res.criterion) : undefined;
      view.tests.push({
        id: t.id, title: t.title, canonical: t.use, category: t.category,
        rows: (res?.leaderboard ?? []).map((row) => {
          const c = contenders.get(row.contender);
          const tile = tileFor(t, row) ?? undefined;
          return { rank: row.rank, name: c?.name ?? row.contender, model: c?.model ?? '', score: row.score, lo: row.lo, hi: row.hi, ok: !FAILED.has(row.status), status: row.status, ...(tile ? { tile } : {}) };
        }),
      });
      if (!t.use || !res || !crit) continue;
      const b = bucket(t.use, crit, t.title, t.category);
      const idxOf = (cid: string) => {
        const c = contenders.get(cid)!;
        const { key, label } = contenderKey(c);
        let i = b.idx.get(key);
        if (i === undefined) {
          i = b.models.length;
          b.idx.set(key, i);
          b.models.push(c.model);
        }
        const name = `${c.name ?? c.id}${label ? ` · ${label}` : ''}`;
        const nm = b.names.get(key) ?? b.names.set(key, new Map()).get(key)!;
        nm.set(name, (nm.get(name) ?? 0) + 1);
        return i;
      };
      // Gallery: the counted attempt of every contender, from every ranking (examples too, labelled).
      for (const row of res.leaderboard) {
        const tile = tileFor(t, row);
        if (tile) b.gallery.push(tile);
      }
      if (exampleSource) {
        skip('example', res.judgments_used);
        continue;
      }
      // Template examples are N0 by nature; in a preview they are shown anyway, labelled.
      const okLevel = (run: { evidence?: { level?: string } } | undefined) => (!!r.example_data && o.includeExamples) || levelRank(run?.evidence?.level) >= levelRank(o.minLevel);
      let used = 0;
      for (const j of r.judgments) {
        if (j.test !== t.id) continue;
        if (criterionMap.get(j.criterion) !== crit) {
          if (!criterionMap.get(j.criterion)) skip('local_criterion');
          continue;
        }
        if (j.judge.startsWith('sample:') && !o.includeExamples) { skip('sample_judge'); continue; }
        if (!j.blind) { skip('not_blind'); continue; }
        const ra = runOf.get(`${t.id}|${j.a}`);
        const rb = runOf.get(`${t.id}|${j.b}`);
        if (!ra || !rb) continue;
        if (!okLevel(ra) || !okLevel(rb)) { skip('low_evidence'); continue; }
        const i = idxOf(ra.contender);
        const k = idxOf(rb.contender);
        if (i === k) continue;
        b.pairs.push({ i, j: k, s: j.winner === 'a' ? 1 : j.winner === 'b' ? 0 : 0.5, source: sIdx });
        used++;
      }
      // Failures lose to every valid attempt of the same ranking and test.
      const counted = res.leaderboard.map((row) => ({ row, run: runOf.get(`${t.id}|${row.contender}#${row.attempt}`) })).filter((x) => x.run && okLevel(x.run));
      for (const f of counted.filter((x) => FAILED.has(x.row.status))) {
        for (const ok of counted.filter((x) => !FAILED.has(x.row.status))) {
          b.pairs.push({ i: idxOf(ok.row.contender), j: idxOf(f.row.contender), s: 1, source: sIdx });
          b.derived++;
          used++;
        }
      }
      if (used) {
        for (const x of counted) {
          const i = idxOf(x.row.contender);
          (b.inRankings.get(i) ?? b.inRankings.set(i, new Set()).get(i)!).add(src.slug);
        }
        view.pairsUsed += used;
      }
    }
    if (!r.tests.some((t) => t.use)) skip('local_test', r.judgments.length);
  });

  const tests: TestAgg[] = [];
  for (const b of buckets.values()) {
    const n = b.models.length;
    const keys = [...b.idx.keys()];
    const nameOf = (i: number) => [...b.names.get(keys[i]!)!.entries()].sort((x, y) => y[1] - x[1])[0]![0];
    const groups = b.pairs.length ? components(n, b.pairs) : [];
    const main = groups[0] ?? [];
    let rows: ScaleRow[] = [];
    if (main.length >= 2) {
      const local = new Map(main.map((g, k) => [g, k]));
      const sub = b.pairs.filter((p) => local.has(p.i) && local.has(p.j)).map((p) => ({ ...p, i: local.get(p.i)!, j: local.get(p.j)! }));
      const est = estimate(main.length, sub);
      rows = main
        .map((g, k) => ({ rank: 0, key: keys[g]!, name: nameOf(g), model: b.models[g]!, ...est[k]!, rankings: b.inRankings.get(g)?.size ?? 0, tiles: b.gallery.filter((x) => x.key === keys[g]) }))
        .sort((x, y) => y.lo - x.lo || y.score - x.score)
        .map((row, k) => ({ ...row, rank: k + 1 }));
    }
    // A ranking is "in the scale" when its models are linked to the main group.
    for (const g of rows.length ? main : []) for (const slug of b.inRankings.get(g) ?? []) b.rankings.add(slug);
    const apart = groups.slice(rows.length ? 1 : 0).map((g) => ({ names: g.map(nameOf), rankings: [...new Set(g.flatMap((i) => [...(b.inRankings.get(i) ?? [])]))] }));
    tests.push({ key: b.key, slug: testSlug(b.key), title: b.title, category: b.category, criterion: b.criterion, rankings: [...b.rankings], pairs: b.pairs.length, derived: b.derived, rows, apart, gallery: b.gallery });
  }
  const linked = new Set(tests.flatMap((t) => t.rankings));
  for (const v of views) {
    v.inScale = linked.has(v.slug);
    if (!v.inScale && v.pairsUsed) v.excluded.not_linked = v.pairsUsed;
  }
  tests.sort((x, y) => y.rankings.length - x.rankings.length || y.gallery.length - x.gallery.length);
  views.sort((x, y) => Number(y.inScale) - Number(x.inScale) || y.pairsUsed - x.pairsUsed || x.title.localeCompare(y.title));
  return { spec: 'aggregate/0.1', generated_at: now.toISOString(), options: o, example_data: o.includeExamples && sources.some((s) => s.ranking.example_data), sources: views, tests };
}
