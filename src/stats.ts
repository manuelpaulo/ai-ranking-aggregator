// Bradley-Terry on pairs pooled from many rankings.
//
// Same model as my-ai-leaderboard (ties half, weak prior: one virtual tie
// against an average opponent), so a ranking and the aggregate read alike.
// Intervals: two-level bootstrap. Rankings are resampled first, then the
// judgments inside each one, because votes from one ranking are not
// independent of each other. Fixed seed: same data, same page.

export interface Pair {
  i: number;
  j: number;
  /** Score of i: 1 win, 0.5 tie, 0 loss. */
  s: number;
  /** Which ranking the pair came from (bootstrap cluster). */
  source: number;
}

export interface Estimate {
  score: number;
  lo: number;
  hi: number;
  n: number;
}

const PRIOR = 1;

export function fit(n: number, pairs: readonly Pick<Pair, 'i' | 'j' | 's'>[], iters = 400): number[] {
  const w = Array.from({ length: n }, () => new Float64Array(n));
  for (const c of pairs) {
    w[c.i]![c.j]! += c.s;
    w[c.j]![c.i]! += 1 - c.s;
  }
  let p = new Float64Array(n).fill(1);
  for (let it = 0; it < iters; it++) {
    const next = new Float64Array(n);
    let delta = 0;
    for (let i = 0; i < n; i++) {
      let wins = PRIOR * 0.5;
      let denom = PRIOR / (p[i]! + 1);
      for (let j = 0; j < n; j++) {
        const games = i === j ? 0 : w[i]![j]! + w[j]![i]!;
        if (!games) continue;
        wins += w[i]![j]!;
        denom += games / (p[i]! + p[j]!);
      }
      next[i] = wins / denom;
      delta = Math.max(delta, Math.abs(Math.log(next[i]!) - Math.log(p[i]!)));
    }
    p = next;
    if (delta < 1e-9) break;
  }
  return Array.from(p);
}

/** Expected win rate (0-100) of each contender against the others. */
export function expected(p: readonly number[]): number[] {
  const n = p.length;
  if (n < 2) return p.map(() => 50);
  return p.map((pi, i) => {
    let s = 0;
    for (let j = 0; j < n; j++) if (j !== i) s += pi / (pi + p[j]!);
    return (100 * s) / (n - 1);
  });
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function estimate(n: number, pairs: readonly Pair[], o: { samples?: number; seed?: number } = {}): Estimate[] {
  const point = expected(fit(n, pairs));
  const counts = new Array<number>(n).fill(0);
  for (const c of pairs) {
    counts[c.i]!++;
    counts[c.j]!++;
  }
  const bySource = new Map<number, Pair[]>();
  for (const c of pairs) (bySource.get(c.source) ?? bySource.set(c.source, []).get(c.source)!).push(c);
  const groups = [...bySource.values()];
  const rand = mulberry32(o.seed ?? 1);
  const samples = o.samples ?? 400;
  const draws: number[][] = Array.from({ length: n }, () => []);
  for (let b = 0; b < samples; b++) {
    const sample: Pair[] = [];
    for (let g = 0; g < groups.length; g++) {
      const grp = groups[Math.floor(rand() * groups.length)]!;
      for (let k = 0; k < grp.length; k++) sample.push(grp[Math.floor(rand() * grp.length)]!);
    }
    expected(fit(n, sample, 150)).forEach((v, i) => draws[i]!.push(v));
  }
  const q = (xs: number[], f: number) => {
    const s = [...xs].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.max(0, Math.floor(f * (s.length - 1))))]!;
  };
  return point.map((score, i) => ({ score, lo: Math.min(score, q(draws[i]!, 0.025)), hi: Math.max(score, q(draws[i]!, 0.975)), n: counts[i]! }));
}

/** Groups of contenders linked by comparisons. Only a connected group shares a scale. */
export function components(n: number, pairs: readonly Pick<Pair, 'i' | 'j'>[]): number[][] {
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x]!)));
  for (const c of pairs) parent[find(c.i)] = find(c.j);
  const groups = new Map<number, number[]>();
  for (let i = 0; i < n; i++) (groups.get(find(i)) ?? groups.set(find(i), []).get(find(i))!).push(i);
  return [...groups.values()].sort((a, b) => b.length - a.length);
}
