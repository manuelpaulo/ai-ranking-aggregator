// fetch: reads ranking.json from every registry URL and keeps an immutable
// copy of each version (content-addressed by SHA-256) in the cache folder.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { RankingJson, Source } from './types.ts';

export const USER_AGENT = 'ai-ranking-aggregator/0.1 (+https://airankingaggregator.com)';
const MAX_BYTES = 20 * 1024 * 1024;

export interface RegistryEntry {
  url: string;
  added?: string;
  /** Example rankings shipped with this site: a local folder, published under serve_at. */
  serve_at?: string;
  example?: boolean;
}

/** Real rankings, plus the examples when asked for. */
export function readRegistry(file: string, withExamples = false): RegistryEntry[] {
  const j = JSON.parse(readFileSync(file, 'utf8')) as { rankings?: RegistryEntry[]; examples?: RegistryEntry[] };
  return [...(j.rankings ?? []), ...(withExamples ? (j.examples ?? []).map((e) => ({ ...e, example: true })) : [])];
}

/** Site base URL with a trailing slash. Local folders become file: URLs (for previews and tests). */
export function baseUrl(url: string, relativeTo = process.cwd()): string {
  const u = /^[a-z]+:\/\//i.test(url) ? url : pathToFileURL(resolve(relativeTo, url)).href;
  return u.replace(/ranking\.json$/, '').replace(/\/?$/, '/');
}

/** "someone.github.io/pelican/" → "someone-github-io-pelican" */
export function slugOf(base: string): string {
  const u = new URL(base);
  const raw = u.protocol === 'file:' ? `local${u.pathname}` : `${u.host}${u.pathname}`;
  return raw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
}

/** The slug of a registry entry: hosted examples are named after where they are served. */
export function entrySlug(e: RegistryEntry, registryDir: string): string {
  return e.serve_at ? e.serve_at.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : slugOf(baseUrl(e.url, registryDir));
}

async function exists(url: string): Promise<boolean> {
  try {
    if (url.startsWith('file:')) return existsSync(fileURLToPath(url));
    const res = await fetch(url, { method: 'HEAD', headers: { 'user-agent': USER_AGENT }, redirect: 'follow', signal: AbortSignal.timeout(10_000) });
    return res.ok && (res.headers.get('content-type') ?? '').startsWith('image/');
  } catch {
    return false;
  }
}

async function download(url: string): Promise<Buffer> {
  if (url.startsWith('file:')) return readFileSync(fileURLToPath(url));
  const res = await fetch(url, { headers: { 'user-agent': USER_AGENT, accept: 'application/json' }, redirect: 'follow', signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const len = Number(res.headers.get('content-length') ?? 0);
  if (len > MAX_BYTES) throw new Error(`ranking.json is ${Math.round(len / 1048576)} MB (limit 20 MB)`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_BYTES) throw new Error('ranking.json is over 20 MB');
  return buf;
}

export interface FetchReport {
  url: string;
  slug?: string;
  status: 'new' | 'updated' | 'unchanged' | 'error';
  sha256?: string;
  error?: string;
}

export async function fetchAll(entries: RegistryEntry[], cache: string, registryDir: string): Promise<FetchReport[]> {
  const out: FetchReport[] = [];
  for (const e of entries) {
    const base = baseUrl(e.url, registryDir);
    const slug = entrySlug(e, registryDir);
    try {
      const buf = await download(new URL('ranking.json', base).href);
      const ranking = JSON.parse(buf.toString('utf8')) as RankingJson;
      const sha = createHash('sha256').update(buf).digest('hex');
      const snapDir = join(cache, 'snapshots', slug);
      mkdirSync(snapDir, { recursive: true });
      const snap = join(snapDir, `${sha}.json`);
      const latestFile = join(cache, 'sources', `${slug}.json`);
      const prev = existsSync(latestFile) ? (JSON.parse(readFileSync(latestFile, 'utf8')) as Source).sha256 : null;
      if (!existsSync(snap)) writeFileSync(snap, buf);
      const ogUrl = new URL('og.png', base).href;
      const og = (await exists(ogUrl)) ? ogUrl : undefined;
      const source: Source = { slug, url: base, sha256: sha, fetched_at: new Date().toISOString(), ...(og ? { og } : {}), ranking };
      mkdirSync(join(cache, 'sources'), { recursive: true });
      const prevOg = existsSync(latestFile) ? (JSON.parse(readFileSync(latestFile, 'utf8')) as Source).og : undefined;
      if (prev !== sha || prevOg !== og) writeFileSync(latestFile, JSON.stringify(source));
      out.push({ url: base, slug, sha256: sha, status: prev === null ? 'new' : prev === sha ? 'unchanged' : 'updated' });
    } catch (err) {
      out.push({ url: base, slug, status: 'error', error: (err as Error).message });
    }
  }
  return out;
}
