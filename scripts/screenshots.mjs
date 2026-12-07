// Screenshots of the built site at the four reference widths.
// Usage: PLAYWRIGHT_RUNTIME=<dir with node_modules/playwright> node scripts/screenshots.mjs <dist> <outdir> <light|dark> [path …]
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { createRequire } from 'node:module';

const [dist, outDir, scheme = 'light', ...paths] = process.argv.slice(2);
const { chromium } = createRequire(join(process.env.PLAYWRIGHT_RUNTIME, 'package.json'))('playwright');
const types = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.js': 'text/javascript' };
const server = createServer((req, res) => {
  let p = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
  if (!existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream' });
  res.end(readFileSync(p));
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
for (const path of paths.length ? paths : ['']) {
  for (const w of [1920, 1000, 780, 400]) {
    const page = await browser.newPage({ viewport: { width: w, height: 1000 }, colorScheme: scheme });
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('requestfailed', (r) => errors.push(`failed ${r.url()}`));
    page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
    await page.goto(`http://127.0.0.1:${server.address().port}/${path}`, { waitUntil: 'networkidle' });
    // Scroll through the page so lazy images load before the full-page shot.
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } window.scrollTo(0, 0); });
    await page.evaluate(() => Promise.race([new Promise((r) => setTimeout(r, 5000)), Promise.all([...document.images].map((i) => { i.loading = 'eager'; return i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; }); }))]));
    await page.waitForLoadState('networkidle');
    const name = `${(path || 'home').replace(/[^a-z0-9]+/gi, '-').replace(/-$/, '')}-${scheme}-${w}.png`;
    await page.screenshot({ path: join(outDir, name), fullPage: true });
    console.log(name, errors.length ? `errors: ${[...new Set(errors)].join(' | ')}` : 'ok');
    await page.close();
  }
}
await browser.close();
server.close();
