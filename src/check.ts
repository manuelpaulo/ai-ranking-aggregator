// Light checks on a published ranking. A problem keeps a ranking out of the
// scale but it is still listed, with the reason, so the author can fix it.
import type { RankingJson } from './types.ts';

export const LEVELS = ['N0', 'N1', 'N2', 'N3'] as const;
export const levelRank = (l: string | undefined) => Math.max(0, LEVELS.indexOf((l ?? 'N0') as (typeof LEVELS)[number]));

export interface Check {
  problems: string[];
  /** How sure we are of who published it. */
  author: { confirmed: boolean; how: string };
}

export function checkRanking(r: RankingJson, base: string): Check {
  const problems: string[] = [];
  if (r.spec !== 'ranking/0.1') problems.push(`format "${r.spec}" is not ranking/0.1`);
  for (const k of ['contenders', 'criteria', 'tests', 'runs', 'judgments', 'results'] as const) if (!Array.isArray(r[k])) problems.push(`"${k}" is missing`);
  if (!r.title) problems.push('no title');
  if (!r.license?.data) problems.push('no data license: listed, but no copy is kept');
  if (!r.author || !(r.author.x || r.author.github || r.author.bluesky)) problems.push('no author account (X, GitHub or Bluesky)');
  if (problems.length) return { problems, author: { confirmed: false, how: 'not checked' } };
  const runs = new Set(r.runs.map((x) => `${x.test}|${x.contender}#${x.attempt}`));
  const bad = r.judgments.filter((j) => !runs.has(`${j.test}|${j.a}`) || !runs.has(`${j.test}|${j.b}`)).length;
  if (bad) problems.push(`${bad} judgment(s) point to attempts that are not in the file`);
  const contenders = new Set(r.contenders.map((c) => c.id));
  if (r.runs.some((x) => !contenders.has(x.contender))) problems.push('some attempts belong to unknown contenders');
  // Authorship: a GitHub Pages site under the author's own account confirms it.
  const host = /^https:\/\/([a-z0-9-]+)\.github\.io\//i.exec(base)?.[1]?.toLowerCase();
  const author = host && r.author.github?.toLowerCase() === host
    ? { confirmed: true, how: `published on ${host}.github.io, the author's GitHub account` }
    : { confirmed: false, how: 'author account not confirmed: the site is not on the author\'s own GitHub Pages' };
  return { problems, author };
}
