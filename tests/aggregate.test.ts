import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aggregate } from '../src/aggregate.ts';
import { estimate, components, type Pair } from '../src/stats.ts';
import { checkRanking } from '../src/check.ts';
import { slugOf, baseUrl } from '../src/fetch.ts';
import type { RankingJson, Source } from '../src/types.ts';

// A minimal ranking: contenders, one registry test, blind votes.
function ranking(o: { models: string[]; votes: Array<[number, number, 'a' | 'b' | 'tie']>; level?: string; example?: boolean; blind?: boolean; judge?: string; failed?: number[]; use?: string }): RankingJson {
  const ids = o.models.map((_, i) => `c${i}`);
  return {
    spec: 'ranking/0.1', title: `R ${o.models.join(',')}`, author: { github: 'someone' }, license: { data: 'CC-BY-4.0' }, example_data: !!o.example, trust_level: o.level ?? 'N1',
    contenders: o.models.map((m, i) => ({ id: ids[i]!, name: m.split('/')[1], model: m, interface: 'api' })),
    criteria: [{ id: 'pref', maps_to: 'canon/overall.preference' }],
    tests: [{ id: 't', use: o.use ?? 'canon/svg/pelican-bicycle@1', title: 'Pelican', category: 'svg', attempts: 1, selection: 'first' }],
    runs: ids.map((c, i) => ({ test: 't', contender: c, attempt: 1, status: o.failed?.includes(i) ? 'failed' : 'ok', artifacts: o.failed?.includes(i) ? [] : [{ type: 'svg' as const, path: 'p.svg', sha256: 'x', url: `runs/t/${c}/1/p.svg` }], evidence: { level: o.level ?? 'N1' } })),
    judgments: o.votes.map(([a, b, w]) => {
      const [x, y] = [`c${a}#1`, `c${b}#1`];
      return { type: 'pair' as const, test: 't', criterion: 'pref', judge: o.judge ?? 'human:x/@j', a: x, b: y, winner: w, blind: o.blind ?? true };
    }),
    results: [{ test: 't', criterion: 'pref', judgments_used: o.votes.length, leaderboard: ids.map((c, i) => ({ rank: i + 1, contender: c, attempt: 1, status: o.failed?.includes(i) ? 'failed' : 'ok', score: 50, lo: 0, hi: 100, win_rate: null, comparisons: 0 })) }],
  };
}
const src = (r: RankingJson, slug: string): Source => ({ slug, url: `https://${slug}.github.io/r/`, sha256: 'abc', fetched_at: '2026-12-06T00:00:00Z', ranking: r });
const many = (a: number, b: number, n: number, w: 'a' | 'b' | 'tie' = 'a') => Array.from({ length: n }, () => [a, b, w] as [number, number, 'a' | 'b' | 'tie']);
const opts = { minLevel: 'N1' as const, includeExamples: false };

test('stats: the stronger model scores higher; separate groups are found', () => {
  const pairs: Pair[] = [...Array(20)].map((_, k) => ({ i: 0, j: 1, s: k < 16 ? 1 : 0, source: k % 2 }));
  const e = estimate(2, pairs);
  assert.ok(e[0]!.score > e[1]!.score);
  assert.ok(e[0]!.lo <= e[0]!.score && e[0]!.score <= e[0]!.hi);
  assert.deepEqual(components(4, [{ i: 0, j: 1 }, { i: 2, j: 3 }]).map((g) => g.length), [2, 2]);
});

test('rankings that share a model are put on one scale', () => {
  const r1 = ranking({ models: ['a/alpha', 'b/beta'], votes: many(0, 1, 10) });
  const r2 = ranking({ models: ['b/beta', 'c/gamma'], votes: many(0, 1, 10) });
  const agg = aggregate([src(r1, 'one'), src(r2, 'two')], opts);
  const t = agg.tests[0]!;
  assert.deepEqual(t.rows.map((r) => r.model), ['a/alpha', 'b/beta', 'c/gamma']);
  assert.equal(t.rows.find((r) => r.model === 'b/beta')!.rankings, 2);
  assert.equal(t.apart.length, 0);
  assert.ok(agg.sources.every((s) => s.inScale));
});

test('no shared model: the smaller group is shown apart, not on the scale', () => {
  const r1 = ranking({ models: ['a/alpha', 'b/beta', 'c/gamma'], votes: [...many(0, 1, 5), ...many(1, 2, 5)] });
  const r2 = ranking({ models: ['d/delta', 'e/eps'], votes: many(0, 1, 5) });
  const agg = aggregate([src(r1, 'one'), src(r2, 'two')], opts);
  assert.equal(agg.tests[0]!.rows.length, 3);
  assert.deepEqual(agg.tests[0]!.apart[0]!.names.sort(), ['delta', 'eps']);
  assert.equal(agg.sources.find((s) => s.slug === 'two')!.inScale, false);
  assert.ok(agg.sources.find((s) => s.slug === 'two')!.excluded.not_linked);
});

test('what stays out: N0, examples, example votes, votes with names, own tests', () => {
  const cases: Array<[string, RankingJson]> = [
    ['low_evidence', ranking({ models: ['a/x', 'b/y'], votes: many(0, 1, 4), level: 'N0' })],
    ['example', ranking({ models: ['a/x', 'b/y'], votes: many(0, 1, 4), example: true })],
    ['sample_judge', ranking({ models: ['a/x', 'b/y'], votes: many(0, 1, 4), judge: 'sample:template' })],
    ['not_blind', ranking({ models: ['a/x', 'b/y'], votes: many(0, 1, 4), blind: false })],
  ];
  for (const [why, r] of cases) {
    const agg = aggregate([src(r, 'one')], opts);
    assert.equal(agg.sources[0]!.inScale, false, why);
    assert.ok(agg.sources[0]!.excluded[why], `${why}: ${JSON.stringify(agg.sources[0]!.excluded)}`);
  }
  const own = ranking({ models: ['a/x', 'b/y'], votes: many(0, 1, 4) });
  own.tests[0]!.use = undefined;
  assert.equal(aggregate([src(own, 'one')], opts).tests.length, 0);
  // A preview may include examples (and says so).
  const prev = aggregate([src(cases[1]![1], 'one')], { minLevel: 'N0', includeExamples: true });
  assert.equal(prev.example_data, true);
  assert.equal(prev.tests[0]!.rows.length, 2);
});

test('a failed attempt loses to every valid one of the same ranking', () => {
  const r = ranking({ models: ['a/x', 'b/y', 'c/z'], votes: many(0, 1, 3, 'tie'), failed: [2] });
  const t = aggregate([src(r, 'one')], opts).tests[0]!;
  assert.equal(t.derived, 2);
  assert.equal(t.rows.at(-1)!.model, 'c/z');
});

test('same model id with a different effort is a different row', () => {
  const r = ranking({ models: ['a/x', 'a/x'], votes: many(0, 1, 6) });
  r.contenders[0]!.settings = { effort: 'high' };
  r.contenders[1]!.settings = { effort: 'low' };
  const t = aggregate([src(r, 'one')], opts).tests[0]!;
  assert.deepEqual(t.rows.map((x) => x.name), ['x · effort high', 'x · effort low']);
});

test('checks and authorship', () => {
  const r = ranking({ models: ['a/x', 'b/y'], votes: many(0, 1, 2) });
  assert.equal(checkRanking(r, 'https://someone.github.io/r/').author.confirmed, true);
  assert.equal(checkRanking(r, 'https://other.github.io/r/').author.confirmed, false);
  const bad = { ...r, spec: 'ranking/9' };
  assert.match(checkRanking(bad, 'https://x/').problems[0]!, /not ranking\/0\.1/);
  const agg = aggregate([src(bad, 'one')], opts);
  assert.equal(agg.sources[0]!.inScale, false);
  assert.equal(slugOf(baseUrl('https://Someone.github.io/my-pelicans')), 'someone-github-io-my-pelicans');
  assert.equal(baseUrl('https://a.github.io/r/ranking.json'), 'https://a.github.io/r/');
});

test('playable results, owners who cannot vote, no author link on example data', () => {
  const r = ranking({ models: ['x/a', 'x/b'], votes: many(0, 1, 4) });
  r.runs[0]!.artifacts = [{ type: 'link', url: 'https://someone.github.io/game/', platform: 'other', playable: true, preview: { path: 'p.png', sha256: 'x', url: 'runs/t/c0/1/p.png' } }];
  r.author = { github: 'Someone', x: '@someone' };
  const a = aggregate([src(r, 'alice')], opts);
  const s = a.sources[0]!;
  assert.equal(s.counts.playable, 1);
  assert.equal(s.tests[0]!.rows.find((x) => x.name === 'a')?.tile?.kind, 'play');
  assert.equal(s.tests[0]!.rows.find((x) => x.name === 'a')?.tile?.href, 'https://someone.github.io/game/');
  assert.deepEqual(s.owners.sort(), ['alice', 'someone'], 'declared account and the github.io host both own it');
  // A playable link must be https; anything else is shown as a plain link.
  r.runs[0]!.artifacts = [{ type: 'link', url: 'javascript:alert(1)', platform: 'other', playable: true }];
  assert.notEqual(aggregate([src(r, 'alice')], opts).sources[0]!.tests[0]!.rows.find((x) => x.name === 'a')?.tile?.kind, 'play');
  const ex = ranking({ models: ['x/a', 'x/b'], votes: [], example: true });
  ex.author = { x: '@example' };
  assert.equal(aggregate([src(ex, 'ex')], { ...opts, includeExamples: true }).sources[0]!.author.url, undefined);
});
