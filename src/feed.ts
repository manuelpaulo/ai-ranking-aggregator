// feed.xml (Atom: newest rankings first) and sitemap.xml.
import { SITE, absUrl, creators, esc } from './render.ts';
import type { Aggregate } from './aggregate.ts';

type Source = Aggregate['sources'][number];

/** When each ranking was first seen, kept between builds so a ranking's place in the feed never moves. */
export function firstSeen(a: Aggregate, known: Record<string, string>, now: string): Record<string, string> {
  const out = { ...known };
  for (const s of a.sources) out[s.slug] ??= s.fetched_at ?? now;
  return out;
}

export function renderFeed(a: Aggregate, seen: Record<string, string>): string {
  const sources = [...a.sources].sort((x, y) => (seen[y.slug] ?? '').localeCompare(seen[x.slug] ?? '') || x.title.localeCompare(y.title));
  const updated = sources.reduce((m, s) => [m, s.generated_at ?? '', seen[s.slug] ?? ''].sort().at(-1)!, '') || a.generated_at;
  const entry = (s: Source) => {
    const page = `${SITE.url}r/${s.slug}/`;
    const tests = s.tests.map((t) => t.title ?? t.id);
    const what = `${s.title}, a personal AI model ranking by ${s.author.label}: ${tests.length === 1 ? '1 test' : `${tests.length} tests`} (${tests.join(', ')}).${s.example ? ' Example data: not real models.' : ''}`;
    const img = s.og ? `<p><img src="${esc(absUrl(s.og))}" alt="${esc(s.title)}" width="1200" height="630"></p>` : '';
    return `  <entry>
    <title>${esc(s.title)}</title>
    <link rel="alternate" type="text/html" href="${esc(page)}"/>
    <id>${esc(page)}</id>
    <published>${seen[s.slug]}</published>
    <updated>${[s.generated_at ?? '', seen[s.slug]].sort().at(-1)}</updated>
    <author><name>${esc(s.author.label)}</name><uri>${esc(`${SITE.url}c/${creatorOf(a, s)}/`)}</uri></author>
${s.tests.map((t) => `    <category term="${esc(t.id)}" label="${esc(t.title ?? t.id)}"/>`).join('\n')}
    <summary>${esc(what)}</summary>
    <content type="html">${esc(`${img}<p>${esc(what)}</p><p><a href="${esc(page)}">Open the ranking</a></p>`)}</content>
  </entry>`;
  };
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>New rankings · ${esc(SITE.name)}</title>
  <subtitle>Personal AI model rankings (vibe tests), newest first.</subtitle>
  <link rel="self" type="application/atom+xml" href="${SITE.url}feed.xml"/>
  <link rel="alternate" type="text/html" href="${SITE.url}"/>
  <id>${SITE.url}</id>
  <updated>${updated}</updated>
  <icon>${SITE.url}assets/favicon.svg</icon>
${sources.slice(0, 50).map(entry).join('\n')}
</feed>
`;
}

function creatorOf(a: Aggregate, s: Source): string {
  return creators(a).find((c) => c.sources.some((x) => x.slug === s.slug))?.slug ?? '';
}

export function renderSitemap(a: Aggregate, hostedPaths: string[]): string {
  const day = (d?: string) => (d ? `<lastmod>${d.slice(0, 10)}</lastmod>` : '');
  const urls: string[] = [`<url><loc>${SITE.url}</loc>${day(a.generated_at)}</url>`];
  for (const t of a.tests) urls.push(`<url><loc>${SITE.url}t/${esc(t.slug)}/</loc>${day(a.generated_at)}</url>`);
  for (const s of a.sources) urls.push(`<url><loc>${SITE.url}r/${esc(s.slug)}/</loc>${day(s.generated_at)}</url>`);
  for (const c of creators(a)) urls.push(`<url><loc>${SITE.url}c/${esc(c.slug)}/</loc></url>`);
  for (const p of ['submit/', 'rules/', 'privacy/']) urls.push(`<url><loc>${SITE.url}${p}</loc></url>`);
  for (const p of hostedPaths) urls.push(`<url><loc>${SITE.url}${esc(p.replace(/^\/|\/$/g, ''))}/</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => '  ' + u).join('\n')}
</urlset>
`;
}
