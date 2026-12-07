// Writes the extra example rankings (examples-src/*), each by one of three made-up
// creators (@user1.demo, @user2.demo, @user3.demo):
// made-up models, made-up votes, short made-up videos (a drawn scene with a
// slow camera move) and small Breakout games that really run.
// Everything here is example data and is labelled as such.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { mulberry32 } from '../src/stats.ts';
import { breakoutHtml } from './play/breakout.ts';
import { paddleHtml } from './play/paddle.ts';
import { flyerHtml } from './play/flyer.ts';
import { dodgeHtml } from './play/dodge.ts';
import { memoryHtml } from './play/memory.ts';
import type { GameLook } from './play/common.ts';

type Game = 'breakout' | 'paddle' | 'flyer' | 'dodge' | 'memory';
const GAMES: Record<Game, (o: GameLook) => string> = { breakout: breakoutHtml, paddle: paddleHtml, flyer: flyerHtml, dodge: dodgeHtml, memory: memoryHtml };

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FRAMEWORK = process.argv[2] ?? join(ROOT, '../my-ai-leaderboard');
const PELICAN_SHA = 'b60df10b578f3008ff256ad7120b43e295aa9f43ca3daa9031aacd8aa706db6d';
const RUN_SCHEMA = 'https://raw.githubusercontent.com/manuelpaulo/my-ai-leaderboard/main/packages/spec/schemas/run.schema.json';
const sha = (b: string | Buffer) => createHash('sha256').update(b).digest('hex');

// ---------- scenes and videos ----------
type Scene = (q: number, hue: string, t?: number) => string;

/** Browser for the video frames: Playwright from PLAYWRIGHT_RUNTIME (a folder with node_modules/playwright). */
let browser: { newPage(o: object): Promise<{ setContent(h: string): Promise<void>; screenshot(o: object): Promise<Buffer> }>; close(): Promise<void> } | undefined;
async function framePage() {
  if (!browser) {
    const runtime = process.env.PLAYWRIGHT_RUNTIME;
    if (!runtime) throw new Error('PLAYWRIGHT_RUNTIME is needed to draw the example videos');
    const { chromium } = createRequire(join(runtime, 'node_modules/'))('playwright');
    browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  }
  return browser!.newPage({ viewport: { width: 960, height: 540 } });
}

/** A short video of an animated scene (6 s, one seamless loop at 24 fps) and its poster, with Chrome and ffmpeg. */
async function sceneVideo(draw: (t: number) => string): Promise<{ mp4: Buffer; poster: Buffer }> {
  const page = await framePage();
  const tmp = mkdtempSync(join(tmpdir(), 'vid-'));
  const html = (t: number) => `<!doctype html><style>html,body{margin:0;overflow:hidden;background:#000}svg{display:block;width:100vw;height:100vh}</style><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 270" preserveAspectRatio="xMidYMid slice">${draw(t)}</svg>`;
  try {
    const N = 144;
    for (let i = 0; i < N; i++) {
      await page.setContent(html(i / N));
      writeFileSync(join(tmp, `f${String(i).padStart(3, '0')}.jpg`), await page.screenshot({ type: 'jpeg', quality: 90 }));
    }
    await page.setContent(html(0.32));
    writeFileSync(join(tmp, 'p.jpg'), await page.screenshot({ type: 'jpeg', quality: 82 }));
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', '24', '-i', join(tmp, 'f%03d.jpg'), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-pix_fmt', 'yuv420p', '-threads', '1', '-movflags', '+faststart', '-an', join(tmp, 'v.mp4')], { stdio: 'ignore', timeout: 120_000 });
    return { mp4: readFileSync(join(tmp, 'v.mp4')), poster: readFileSync(join(tmp, 'p.jpg')) };
  } finally {
    await (page as unknown as { close(): Promise<void> }).close();
    rmSync(tmp, { recursive: true, force: true });
  }
}

// q: quality 0..1 of the made-up result; more detail when higher.
const scenes: Record<string, Scene> = {
  // Video scenes take t (0..1, one loop): everything moves and the loop is seamless.
  cabin: (q, hue, t = 0) => `<rect width="480" height="270" fill="#0E1A33"/>
${Array.from({ length: Math.round(6 + q * 20) }, (_, i) => `<circle cx="${(i * 97) % 480}" cy="${(i * 53) % 120}" r="${1 + (i % 2)}" fill="#fff" fill-opacity="${(0.5 + 0.4 * Math.sin(2 * Math.PI * (t * 2 + i / 5))).toFixed(2)}"/>`).join('')}
<path d="M0 200 Q120 170 240 195 T480 185 V270 H0 Z" fill="#E8EEF6"/>
${q > 0.7 ? '<path d="M60 200 l20 -50 l20 50 z M380 196 l24 -60 l24 60 z" fill="#1F5F3F"/>' : ''}
<rect x="180" y="140" width="${110 + q * 20}" height="70" fill="${hue}"/>
<path d="M170 142 L${235 + q * 10} ${92 - q * 10} L${300 + q * 20} 142 Z" fill="#5B3A29"/>
<rect x="200" y="160" width="26" height="22" fill="#FFC857" fill-opacity="${(0.85 + 0.15 * Math.sin(2 * Math.PI * t * 5)).toFixed(2)}"/>
${q > 0.5 ? `<rect x="250" y="160" width="26" height="22" fill="#FFC857" fill-opacity="${(0.85 + 0.15 * Math.sin(2 * Math.PI * (t * 4 + 0.3))).toFixed(2)}"/><rect x="262" y="96" width="12" height="28" fill="#4A4A4A"/>${[0, 1, 2].map((k) => { const p = (t * 2 + k / 3) % 1; return `<circle cx="${(268 + Math.sin(2 * Math.PI * p) * 6 + p * 14).toFixed(1)}" cy="${(88 - p * 60).toFixed(1)}" r="${(5 + p * 8).toFixed(1)}" fill="#C9CDD6" fill-opacity="${(0.6 * (1 - p)).toFixed(2)}"/>`; }).join('')}` : ''}
${Array.from({ length: Math.round(15 + q * 45) }, (_, i) => `<circle cx="${(((i * 53) % 480) + Math.sin(2 * Math.PI * (t + i / 7)) * 6).toFixed(1)}" cy="${(((i * 37) % 270) + t * 270) % 270}" r="${1.5 + (i % 3) * 0.7}" fill="#fff"/>`).join('')}`,
  street: (q, hue, t = 0) => `<rect width="480" height="270" fill="#141821"/>
<rect x="0" y="190" width="480" height="80" fill="#1E2430"/>
<rect x="40" y="70" width="90" height="120" fill="#262D3B"/><rect x="330" y="50" width="110" height="140" fill="#262D3B"/>
<rect x="60" y="90" width="16" height="16" fill="${hue}"/><rect x="96" y="120" width="16" height="16" fill="${hue}" fill-opacity="${t % 0.5 < 0.4 ? 1 : 0.3}"/>
<rect x="232" y="80" width="5" height="110" fill="#555"/><circle cx="234" cy="78" r="${6 + q * 4}" fill="#FFE08A" fill-opacity="${(0.85 + 0.15 * Math.sin(2 * Math.PI * t * 7)).toFixed(2)}"/>
${q > 0.5 ? '<ellipse cx="234" cy="200" rx="60" ry="8" fill="#FFE08A" fill-opacity=".25"/>' : ''}
${q > 0.4 ? [0, 1, 2].map((k) => { const p = (t * 2 + k / 3) % 1; return `<ellipse cx="${120 + k * 110}" cy="${222 + k * 12}" rx="${(4 + p * 26).toFixed(1)}" ry="${(1.5 + p * 5).toFixed(1)}" fill="none" stroke="#9FB4D9" stroke-opacity="${(0.7 * (1 - p)).toFixed(2)}"/>`; }).join('') : ''}
${q > 0.7 ? `<rect x="${(t * 600 - 120).toFixed(1)}" y="200" width="70" height="18" rx="6" fill="${hue}"/><circle cx="${(t * 600 - 52).toFixed(1)}" cy="208" r="3" fill="#FFE08A"/>` : ''}
${Array.from({ length: Math.round(20 + q * 60) }, (_, i) => `<path d="M${(i * 41) % 480} ${((((i * 29) % 270) + t * 810) % 270).toFixed(1)} l-4 12" stroke="#9FB4D9" stroke-opacity=".6"/>`).join('')}`,
  snake: (q, hue, t = 0) => {
    // The snake goes round a loop of cells; the apple is eaten and comes back.
    const loop: Array<[number, number]> = [];
    for (let x = 4; x <= 19; x++) loop.push([x, 4]);
    for (let y = 5; y <= 9; y++) loop.push([19, y]);
    for (let x = 18; x >= 4; x--) loop.push([x, 9]);
    for (let y = 8; y >= 5; y--) loop.push([4, y]);
    const head = Math.floor(t * loop.length * 2) % loop.length;
    const len = 5 + Math.round(q * 8);
    const body = Array.from({ length: len }, (_, k) => loop[(head - k + loop.length * 4) % loop.length]!);
    return `<rect width="480" height="270" fill="#10161D"/>
${q > 0.4 ? Array.from({ length: 24 }, (_, i) => `<path d="M${20 * i} 0 V270" stroke="#1C252F"/>`).join('') + Array.from({ length: 14 }, (_, i) => `<path d="M0 ${20 * i} H480" stroke="#1C252F"/>`).join('') : ''}
${body.map(([x, y], k) => `<rect x="${x * 20 + 1}" y="${y * 20 + 1}" width="18" height="18" rx="${q > 0.5 ? 5 : 0}" fill="${hue}" fill-opacity="${(1 - (k / len) * 0.5).toFixed(2)}"/>`).join('')}
<circle cx="${body[0]![0] * 20 + 13}" cy="${body[0]![1] * 20 + 7}" r="2.5" fill="#fff"/>
${(t * 2) % 1 < 0.45 ? `<rect x="${12 * 20 + 3}" y="${9 * 20 + 3}" width="14" height="14" rx="${q > 0.5 ? 7 : 0}" fill="#FF5A5F"/>` : ''}
<text x="460" y="30" text-anchor="end" font-family="Arial" font-size="16" fill="#fff">SCORE ${Math.round(q * 40) + Math.floor(t * 2) * 10}</text>`;
  },
  runner: (q, hue, t = 0) => {
    const obstacles = [0, 1, 2].map((k) => (((k * 160 + 300 - t * 480) % 480) + 480) % 480);
    const d = Math.min(...obstacles.map((x) => Math.abs(x + 12 - 104)));
    const jump = d < 70 ? Math.sqrt(1 - (d / 70) ** 2) * 62 : 0;
    return `<rect width="480" height="270" fill="${q > 0.5 ? '#8FD3FF' : '#B8C4CC'}"/>
${q > 0.6 ? `<circle cx="400" cy="50" r="22" fill="#FFE27A"/><path d="M${((40 - t * 480 + 960) % 480).toFixed(1)} 60 q20 -14 40 0 q20 -14 40 0" fill="none" stroke="#fff" stroke-width="6"/>` : ''}
<rect x="0" y="200" width="480" height="70" fill="${q > 0.5 ? '#6BBF59' : '#8A8F94'}"/>
${Array.from({ length: 12 }, (_, i) => `<rect x="${(((i * 40 - t * 480) % 480) + 480) % 480}" y="214" width="14" height="4" fill="#000" fill-opacity=".12"/>`).join('')}
${obstacles.map((x) => `<rect x="${x.toFixed(1)}" y="170" width="24" height="30" fill="#5B3A29"/>`).join('')}
<rect x="90" y="${(160 - jump).toFixed(1)}" width="28" height="40" rx="${q * 10}" fill="${hue}"/>
${q > 0.4 ? `<circle cx="110" cy="${(170 - jump).toFixed(1)}" r="3" fill="#fff"/>` : ''}
<text x="460" y="30" text-anchor="end" font-family="Arial" font-size="16" font-weight="700" fill="#1D2B36">${Math.round(120 + t * 300)} m</text>`;
  },
  aurora: (q, hue, t = 0) => {
    const w = (k: number) => Math.sin(2 * Math.PI * (t + k)) * 18;
    return `<rect width="480" height="270" fill="#06101F"/>
${Array.from({ length: Math.round(8 + q * 30) }, (_, i) => `<circle cx="${(i * 89) % 480}" cy="${(i * 37) % 150}" r="${1 + (i % 2) * 0.6}" fill="#fff" fill-opacity="${(0.55 + 0.35 * Math.sin(2 * Math.PI * (t * 3 + i / 4))).toFixed(2)}"/>`).join('')}
<path d="M-10 ${(110 - q * 20 + w(0)).toFixed(1)} C 100 ${(40 - q * 20 + w(0.25)).toFixed(1)}, 200 ${(150 - q * 10 + w(0.5)).toFixed(1)}, 300 ${(70 - q * 20 + w(0.75)).toFixed(1)} S 470 ${(90 + w(0.1)).toFixed(1)}, 500 50" stroke="${hue}" stroke-width="${18 + q * 22}" stroke-opacity="${(0.45 + 0.15 * Math.sin(2 * Math.PI * t)).toFixed(2)}" fill="none"/>
${q > 0.5 ? `<path d="M-10 ${(140 + w(0.5)).toFixed(1)} C 120 ${(80 + w(0.7)).toFixed(1)}, 220 ${(170 + w(0.2)).toFixed(1)}, 330 ${(100 + w(0.9)).toFixed(1)} S 470 120, 500 90" stroke="#B197FC" stroke-width="16" stroke-opacity=".35" fill="none"/>` : ''}
<path d="M0 230 L70 170 L130 215 L210 150 L290 220 L360 175 L480 225 V270 H0 Z" fill="#0B1A12"/>
${q > 0.65 ? `<path d="M0 252 H480" stroke="#7FDBCA" stroke-opacity="${(0.2 + 0.1 * Math.sin(2 * Math.PI * t)).toFixed(2)}" stroke-width="10"/>` : ''}`;
  },
  fireworks: (q, hue, t = 0) => {
    const shells: Array<[number, number, number, string, number]> = [[140, 90, 30 + q * 25, hue, 0], [320, 70, 25 + q * 20, '#FFD43B', 0.35], [240, 130, 20 + q * 15, '#FF6B9D', 0.6], [410, 120, 22, '#74C0FC', 0.8]];
    const shown = shells.slice(0, q > 0.8 ? 4 : q > 0.6 ? 3 : q > 0.3 ? 2 : 1);
    const one = ([x, y, r, c, off]: [number, number, number, string, number]) => {
      const p = (t + off) % 1;
      if (p < 0.25) return `<circle cx="${x}" cy="${(230 - (p / 0.25) * (230 - y)).toFixed(1)}" r="2.5" fill="${c}"/>`;
      const e = (p - 0.25) / 0.75;
      const rr = r * (1 - (1 - e) ** 3);
      return Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return `<circle cx="${(x + Math.cos(a) * rr).toFixed(1)}" cy="${(y + Math.sin(a) * rr + e * e * 14).toFixed(1)}" r="${(3 - e * 1.5).toFixed(1)}" fill="${c}" fill-opacity="${(1 - e).toFixed(2)}"/>`; }).join('');
    };
    return `<rect width="480" height="270" fill="#0A0A1A"/>${shown.map(one).join('')}
<path d="M0 230 h60 v-40 h30 v40 h40 v-70 h28 v70 h50 v-30 h40 v30 h60 v-55 h30 v55 h142 V270 H0 Z" fill="#14142B"/>
${q > 0.5 ? '<rect x="0" y="252" width="480" height="18" fill="#1E1E40"/>' : ''}`;
  },
  storm: (q, hue, t = 0) => {
    const flash = q > 0.4 && ((t > 0.3 && t < 0.34) || (t > 0.38 && t < 0.4));
    return `<rect width="480" height="270" fill="${flash ? '#5A6478' : q > 0.5 ? '#2B3240' : '#3A3F48'}"/>
<ellipse cx="${(140 + Math.sin(2 * Math.PI * t) * 10).toFixed(1)}" cy="50" rx="130" ry="45" fill="#4A5160"/><ellipse cx="${(350 - Math.sin(2 * Math.PI * t) * 10).toFixed(1)}" cy="40" rx="150" ry="50" fill="#555D6E"/>
${flash ? '<path d="M260 70 l-30 60 h22 l-26 60 l60 -78 h-24 l24 -42 z" fill="#FFF3A3"/>' : ''}
<rect x="0" y="225" width="480" height="45" fill="#1F2A24"/>
<rect x="60" y="185" width="70" height="40" fill="${hue}"/><path d="M52 188 L95 158 L138 188 Z" fill="#3B2F2F"/>
${q > 0.6 ? '<rect x="80" y="198" width="14" height="12" fill="#FFD866"/>' : ''}
${Array.from({ length: Math.round(25 + q * 70) }, (_, i) => `<path d="M${(i * 23) % 480} ${(70 + ((((i * 41) % 200) + t * 600) % 200)).toFixed(1)} l-6 16" stroke="#A5B4CC" stroke-opacity=".7"/>`).join('')}`;
  },
  sunrise: (q, hue, t = 0) => {
    const up = Math.sin(Math.PI * t);
    return `<rect width="480" height="270" fill="${q > 0.5 ? '#FFB38A' : '#D9A58E'}"/>
<rect width="480" height="110" fill="${q > 0.5 ? '#FF8E72' : '#C98F80'}" fill-opacity="${(0.4 + 0.3 * up).toFixed(2)}"/>
<circle cx="240" cy="${(200 - up * 35).toFixed(1)}" r="${40 + q * 25}" fill="#FFE066"/>
<rect x="0" y="175" width="480" height="95" fill="${hue}"/>
${Array.from({ length: Math.round(3 + q * 8) }, (_, i) => `<path d="M${(180 + (i % 3) * 30 + Math.sin(2 * Math.PI * (t * 2 + i / 3)) * 10).toFixed(1)} ${190 + i * 7} h${70 - i * 4}" stroke="#FFE066" stroke-opacity="${(0.4 + 0.3 * up).toFixed(2)}" stroke-width="3"/>`).join('')}
${q > 0.5 ? [0, 1].map((k) => { const x = ((t + k * 0.5) % 1) * 560 - 40; const f = Math.sin(2 * Math.PI * t * 8) * 4; return `<path d="M${x.toFixed(1)} ${60 + k * 20} q8 ${(-8 + f).toFixed(1)} 16 0 q8 ${(-8 + f).toFixed(1)} 16 0" stroke="#3A2E39" stroke-width="3" fill="none"/>`; }).join('') : ''}`;
  },
  fox: (q, hue) => `<rect width="480" height="270" fill="#EEF3F8"/>
<path d="M0 210 Q240 185 480 210 V270 H0 Z" fill="#FFFFFF"/>
<ellipse cx="240" cy="180" rx="${55 + q * 10}" ry="42" fill="${hue}"/>
<path d="M285 195 q${50 + q * 30} 10 ${40 + q * 30} -40" stroke="${hue}" stroke-width="${18 + q * 6}" fill="none" stroke-linecap="round"/>
<circle cx="240" cy="120" r="34" fill="${hue}"/>
<path d="M214 100 l-6 -34 l26 22 Z M266 100 l6 -34 l-26 22 Z" fill="${hue}"/>
${q > 0.3 ? '<path d="M226 132 Q240 152 254 132 Z" fill="#fff"/>' : ''}
<circle cx="228" cy="116" r="4" fill="#222"/><circle cx="252" cy="116" r="4" fill="#222"/><circle cx="240" cy="134" r="4" fill="#222"/>
${q > 0.7 ? Array.from({ length: 14 }, (_, i) => `<circle cx="${(i * 67) % 480}" cy="${(i * 29) % 160}" r="3" fill="#fff" stroke="#D0DBE7"/>`).join('') : ''}`,
  owl: (q, hue) => `<rect width="480" height="270" fill="#1B2440"/>
<circle cx="390" cy="60" r="${20 + q * 10}" fill="#F8F1CF"/>
<path d="M60 205 Q240 190 430 210" stroke="#5B3A29" stroke-width="12" fill="none" stroke-linecap="round"/>
<ellipse cx="240" cy="150" rx="${40 + q * 8}" ry="55" fill="${hue}"/>
${q > 0.4 ? '<ellipse cx="240" cy="170" rx="26" ry="32" fill="#E9D8B4"/>' : ''}
<circle cx="222" cy="125" r="${12 + q * 4}" fill="#fff"/><circle cx="258" cy="125" r="${12 + q * 4}" fill="#fff"/>
<circle cx="222" cy="125" r="6" fill="#111"/><circle cx="258" cy="125" r="6" fill="#111"/>
<path d="M234 140 l6 10 l6 -10 Z" fill="#F59F00"/>
${q > 0.6 ? `<path d="M214 96 l-6 -16 l16 10 Z M266 96 l6 -16 l-16 10 Z" fill="${hue}"/><path d="M225 205 v8 M235 205 v8 M245 205 v8 M255 205 v8" stroke="#F59F00" stroke-width="3"/>` : ''}`,
  bars: (q, hue) => {
    const vals = [42, 65, 80, 55, 30, 22, 18, 26, 48, 70, 88, 60];
    return `<rect width="480" height="270" fill="#fff"/>
${q > 0.4 ? '<text x="40" y="28" font-family="Arial" font-size="15" font-weight="700" fill="#222">Monthly rainfall (mm)</text>' : ''}
${q > 0.6 ? [0, 25, 50, 75, 100].map((v) => `<path d="M40 ${230 - v * 1.7} H460" stroke="#E5E7EB"/><text x="34" y="${234 - v * 1.7}" text-anchor="end" font-family="Arial" font-size="9" fill="#666">${v}</text>`).join('') : ''}
${vals.map((v, i) => `<rect x="${48 + i * 34}" y="${230 - v * 1.7}" width="24" height="${v * 1.7}" fill="${hue}"${q > 0.5 ? ' rx="3"' : ''}/>`).join('')}
<path d="M40 230 H460" stroke="#333"/>
${q > 0.5 ? 'JFMAMJJASOND'.split('').map((m, i) => `<text x="${60 + i * 34}" y="246" text-anchor="middle" font-family="Arial" font-size="10" fill="#444">${m}</text>`).join('') : ''}`;
  },
  donut: (q, hue) => {
    const parts = [0.42, 0.27, 0.18, 0.13];
    const cols = [hue, '#F59F00', '#7950F2', '#ADB5BD'];
    let a0 = -Math.PI / 2;
    const arcs = parts.map((p, i) => {
      const a1 = a0 + p * Math.PI * 2;
      const d = `M${(160 + 80 * Math.cos(a0)).toFixed(1)} ${(135 + 80 * Math.sin(a0)).toFixed(1)} A80 80 0 0 1 ${(160 + 80 * Math.cos(a1)).toFixed(1)} ${(135 + 80 * Math.sin(a1)).toFixed(1)}`;
      a0 = a1;
      return `<path d="${d}" stroke="${cols[i]}" stroke-width="${q > 0.5 ? 34 : 50}" fill="none"/>`;
    }).join('');
    return `<rect width="480" height="270" fill="#fff"/>${arcs}
${q > 0.5 ? '<text x="160" y="141" text-anchor="middle" font-family="Arial" font-size="20" font-weight="700" fill="#222">42%</text>' : ''}
${q > 0.3 ? ['Mobile', 'Desktop', 'Tablet', 'Other'].map((l, i) => `<rect x="300" y="${80 + i * 28}" width="14" height="14" fill="${cols[i]}"/><text x="322" y="${92 + i * 28}" font-family="Arial" font-size="13" fill="#333">${l}${q > 0.7 ? ` · ${Math.round(parts[i]! * 100)}%` : ''}</text>`).join('') : ''}`;
  },
  castle: (q, hue) => {
    const px = (x: number, y: number, c: string) => `<rect x="${x * 15}" y="${y * 15}" width="15" height="15" fill="${c}"/>`;
    const out: string[] = ['<rect width="480" height="270" fill="#5C94FC"/>'];
    for (let x = 0; x < 32; x++) for (let y = 15; y < 18; y++) out.push(px(x, y, '#C84C0C'));
    for (let x = 11; x < 21; x++) for (let y = 8; y < 15; y++) out.push(px(x, y, hue));
    for (const x of [10, 12, 14, 16, 18, 20]) out.push(px(x, 7, hue));
    if (q > 0.4) {
      for (let y = 3; y < 8; y++) out.push(px(13, y, hue), px(17, y, hue));
      out.push(px(13, 2, '#E52521'), px(17, 2, '#E52521'));
    }
    out.push(px(15, 13, '#000'), px(15, 14, '#000'), px(16, 13, '#000'), px(16, 14, '#000'));
    if (q > 0.6) out.push(px(4, 3, '#fff'), px(5, 3, '#fff'), px(6, 3, '#fff'), px(5, 2, '#fff'), px(25, 4, '#fff'), px(26, 4, '#fff'), px(27, 4, '#fff'), px(26, 3, '#fff'));
    return out.join('');
  },
  ship: (q, hue) => {
    const px = (x: number, y: number, c: string) => `<rect x="${x * 15}" y="${y * 15}" width="15" height="15" fill="${c}"/>`;
    const out: string[] = ['<rect width="480" height="270" fill="#0B0B1E"/>'];
    for (let i = 0; i < Math.round(10 + q * 30); i++) out.push(`<rect x="${(i * 71) % 480}" y="${(i * 43) % 270}" width="3" height="3" fill="#fff"/>`);
    const shape = ['....X....', '...XXX...', '..XXXXX..', '.XXOXOXX.', 'XXXXXXXXX', 'X.X...X.X'];
    shape.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') out.push(px(11 + x, 6 + y, ch === 'O' ? (q > 0.5 ? '#74C0FC' : '#fff') : hue)); }));
    if (q > 0.5) out.push(px(12, 12, '#FF922B'), px(18, 12, '#FF922B'));
    if (q > 0.7) out.push(px(15, 3, '#FFE066'), px(15, 2, '#FFE066'));
    return out.join('');
  },
};

// ---------- rankings ----------
interface C { id: string; name: string; model: string; iface: string; settings?: Record<string, string>; strength: number; hue: string; pelicanFrom?: string }
/** svg: the scene is the result itself, as a picture (no video). */
/** game: a small game that really runs (scripts/play), served next to the ranking. */
interface T { id: string; title: string; prompt: string; scene: string; category: string; total: number; game?: Game; svg?: boolean }
/** creator: one of the three made-up people of the demo (@user1.demo…). */
/** pelican: the ranking also runs the pelican test (registry), which links it to the shared scale. */
interface R { name: string; title: string; description: string; accent: string; creator: string; pelican?: boolean; contenders: C[]; tests: T[] }

const RANKINGS: R[] = [
  {
    name: 'cozy-3d-scenes', title: 'Cozy 3D scenes', description: 'Example ranking: cozy 3D scenes made with Three.js, recorded as short videos.', accent: '#0E7490', creator: '@user1.demo',
    contenders: [
      { id: 'model-b', name: 'Model B', model: 'example/model-b', iface: 'chat-app', strength: 0.9, hue: '#8C5A3C', pelicanFrom: 'pelican/runs/pelican-bicycle/model-b/1/pelican.svg' },
      { id: 'model-2', name: 'Model 2', model: 'example/model-2', iface: 'chat-app', strength: 1.6, hue: '#9E4B2F', pelicanFrom: 'battle/runs/pelican-bicycle/new/1/pelican.svg' },
      { id: 'model-g', name: 'Model G', model: 'example/model-g', iface: 'api', strength: 0.1, hue: '#6B6B6B', pelicanFrom: 'pelican/runs/pelican-bicycle/model-d/1/pelican.svg' },
    ],
    tests: [
      { id: 'cozy-cabin', title: 'Cozy cabin in the snow', prompt: 'Make a Three.js scene: a cozy wooden cabin on a snowy night, with warm light in the windows and a slow camera move. Record 30 seconds.', scene: 'cabin', category: '3d-webgl', total: 30 },
      { id: 'rainy-street', title: 'Rainy street at night', prompt: 'Make a Three.js scene: a rainy street at night with a street lamp and reflections on the ground. Record 20 seconds.', scene: 'street', category: '3d-webgl', total: 20 },
    ],
  },
  {
    name: 'browser-games', title: 'One-file browser games', description: 'Example ranking: small games in a single HTML file, two you can play and two recorded while playing.', accent: '#BE185D', creator: '@user2.demo',
    contenders: [
      { id: 'model-a', name: 'Model A', model: 'example/model-a', iface: 'api', settings: { effort: 'high' }, strength: 1.8, hue: '#2F9E44', pelicanFrom: 'pelican/runs/pelican-bicycle/model-a/1/pelican.svg' },
      { id: 'model-1', name: 'Model 1', model: 'example/model-1', iface: 'chat-app', strength: 0.4, hue: '#1971C2', pelicanFrom: 'battle/runs/pelican-bicycle/old/1/pelican.svg' },
      { id: 'model-h', name: 'Model H', model: 'example/model-h', iface: 'agent:example-agent@1.0', strength: 1.0, hue: '#E8590C', pelicanFrom: 'pelican/runs/pelican-bicycle/model-e/1/pelican.svg' },
    ],
    tests: [
      { id: 'snake', title: 'Snake in one HTML file', prompt: 'Write a snake game in a single HTML file, playable with the arrow keys, with a score. Record 40 seconds of play.', scene: 'snake', category: 'browser-game', total: 40 },
      { id: 'breakout', title: 'Brick breaker you can play', prompt: 'Write a brick breaker game in a single HTML file, playable with the arrow keys, the mouse and touch, with a score and lives. Publish it at a URL people can open.', scene: '', category: 'browser-game', total: 0, game: 'breakout' },
      { id: 'cave-flyer', title: 'Cave flyer you can play', prompt: 'Write a one-button cave flying game in a single HTML file: hold to rise, let go to fall, avoid the walls, distance as the score. Publish it at a URL people can open.', scene: '', category: 'browser-game', total: 0, game: 'flyer' },
      { id: 'endless-runner', title: 'Endless runner in one HTML file', prompt: 'Write an endless runner game in a single HTML file: jump over obstacles with the space bar, speed grows over time. Record 25 seconds of play.', scene: 'runner', category: 'browser-game', total: 25 },
    ],
  },
  {
    name: 'night-skies', title: 'Night skies', description: 'Example ranking: night-sky scenes made as animations, recorded as short videos.', accent: '#5F3DC4', creator: '@user1.demo',
    contenders: [
      { id: 'model-c', name: 'Model C', model: 'example/model-c', iface: 'api', settings: { effort: 'medium' }, strength: 0.7, hue: '#63E6BE', pelicanFrom: 'pelican/runs/pelican-bicycle/model-c/1/pelican.svg' },
      { id: 'model-2', name: 'Model 2', model: 'example/model-2', iface: 'chat-app', strength: 1.5, hue: '#69DB7C', pelicanFrom: 'battle/runs/pelican-bicycle/new/1/pelican.svg' },
      { id: 'model-f', name: 'Model F', model: 'example/model-f', iface: 'api', strength: 0.2, hue: '#38D9A9' },
    ],
    tests: [
      { id: 'aurora', title: 'Northern lights over mountains', prompt: 'Make a Three.js scene: northern lights moving slowly over dark mountains, with stars. Record 20 seconds.', scene: 'aurora', category: '3d-webgl', total: 20 },
      { id: 'fireworks', title: 'Fireworks over a city', prompt: 'Make a canvas animation: fireworks bursting over a city skyline at night. Record 15 seconds.', scene: 'fireworks', category: 'html-ui', total: 15 },
    ],
  },
  {
    name: 'retro-arcade', title: 'Retro arcade', description: 'Example ranking: three retro arcade games in a single HTML file, all playable.', accent: '#E8590C', creator: '@user2.demo',
    contenders: [
      { id: 'model-b', name: 'Model B', model: 'example/model-b', iface: 'chat-app', strength: 0.9, hue: '#F08C00', pelicanFrom: 'pelican/runs/pelican-bicycle/model-b/1/pelican.svg' },
      { id: 'model-a', name: 'Model A', model: 'example/model-a', iface: 'api', settings: { effort: 'high' }, strength: 1.7, hue: '#E64980', pelicanFrom: 'pelican/runs/pelican-bicycle/model-a/1/pelican.svg' },
      { id: 'model-g', name: 'Model G', model: 'example/model-g', iface: 'api', strength: 0.3, hue: '#4DABF7', pelicanFrom: 'pelican/runs/pelican-bicycle/model-d/1/pelican.svg' },
    ],
    tests: [
      { id: 'paddle-duel', title: 'Paddle duel you can play', prompt: 'Write a two-paddle tennis game in a single HTML file, you against the computer, first to 5 points. Publish it at a URL people can open.', scene: '', category: 'browser-game', total: 0, game: 'paddle' },
      { id: 'asteroid-dodge', title: 'Asteroid dodge you can play', prompt: 'Write a game in a single HTML file: a ship at the bottom moves left and right to dodge falling asteroids that get faster. Publish it at a URL people can open.', scene: '', category: 'browser-game', total: 0, game: 'dodge' },
      { id: 'memory-match', title: 'Memory match you can play', prompt: 'Write a memory card game in a single HTML file: 16 cards, find the 8 pairs, count the moves. Publish it at a URL people can open.', scene: '', category: 'browser-game', total: 0, game: 'memory' },
    ],
  },
  {
    name: 'svg-animals', title: 'SVG animals', description: 'Example ranking: animals drawn as SVG from one prompt, the pelican on a bicycle included.', accent: '#C2255C', creator: '@user2.demo', pelican: true,
    contenders: [
      { id: 'model-e', name: 'Model E', model: 'example/model-e', iface: 'chat-app', strength: 1.1, hue: '#E8590C', pelicanFrom: 'pelican/runs/pelican-bicycle/model-e/1/pelican.svg' },
      { id: 'model-1', name: 'Model 1', model: 'example/model-1', iface: 'chat-app', strength: 0.5, hue: '#D9480F', pelicanFrom: 'battle/runs/pelican-bicycle/old/1/pelican.svg' },
      { id: 'model-a', name: 'Model A', model: 'example/model-a', iface: 'api', settings: { effort: 'high' }, strength: 1.6, hue: '#F76707', pelicanFrom: 'pelican/runs/pelican-bicycle/model-a/1/pelican.svg' },
    ],
    tests: [
      { id: 'fox-snow', title: 'Fox sitting in the snow', prompt: 'Generate an SVG of a fox sitting in the snow.', scene: 'fox', category: 'svg', total: 0, svg: true },
      { id: 'owl-branch', title: 'Owl on a branch at night', prompt: 'Generate an SVG of an owl on a branch at night.', scene: 'owl', category: 'svg', total: 0, svg: true },
    ],
  },
  {
    name: 'charts', title: 'Charts from one prompt', description: 'Example ranking: data charts drawn as SVG from one prompt.', accent: '#1971C2', creator: '@user3.demo',
    contenders: [
      { id: 'model-d', name: 'Model D', model: 'example/model-d', iface: 'api', strength: 0.6, hue: '#228BE6', pelicanFrom: 'pelican/runs/pelican-bicycle/model-d/1/pelican.svg' },
      { id: 'model-2', name: 'Model 2', model: 'example/model-2', iface: 'chat-app', strength: 1.4, hue: '#1C7ED6', pelicanFrom: 'battle/runs/pelican-bicycle/new/1/pelican.svg' },
      { id: 'model-h', name: 'Model H', model: 'example/model-h', iface: 'agent:example-agent@1.0', strength: 1.0, hue: '#4C6EF5', pelicanFrom: 'pelican/runs/pelican-bicycle/model-e/1/pelican.svg' },
    ],
    tests: [
      { id: 'rainfall-bars', title: 'Bar chart of monthly rainfall', prompt: 'Generate an SVG bar chart of monthly rainfall for one year, with a title, axis and month labels.', scene: 'bars', category: 'svg', total: 0, svg: true },
      { id: 'traffic-donut', title: 'Donut chart of traffic by device', prompt: 'Generate an SVG donut chart of website traffic by device (mobile 42%, desktop 27%, tablet 18%, other 13%), with a legend.', scene: 'donut', category: 'svg', total: 0, svg: true },
    ],
  },
  {
    name: 'weather-scenes', title: 'Weather scenes', description: 'Example ranking: weather scenes made as animations, recorded as short videos.', accent: '#2B8A3E', creator: '@user3.demo',
    contenders: [
      { id: 'model-c', name: 'Model C', model: 'example/model-c', iface: 'api', settings: { effort: 'medium' }, strength: 0.8, hue: '#2F9E44', pelicanFrom: 'pelican/runs/pelican-bicycle/model-c/1/pelican.svg' },
      { id: 'model-b', name: 'Model B', model: 'example/model-b', iface: 'chat-app', strength: 1.0, hue: '#1864AB', pelicanFrom: 'pelican/runs/pelican-bicycle/model-b/1/pelican.svg' },
      { id: 'model-1', name: 'Model 1', model: 'example/model-1', iface: 'chat-app', strength: 0.4, hue: '#0B7285', pelicanFrom: 'battle/runs/pelican-bicycle/old/1/pelican.svg' },
    ],
    tests: [
      { id: 'thunderstorm', title: 'Thunderstorm over a farm', prompt: 'Make a canvas animation: a thunderstorm over a small farm, with rain and lightning. Record 15 seconds.', scene: 'storm', category: 'html-ui', total: 15 },
      { id: 'sunrise-sea', title: 'Sunrise over the sea', prompt: 'Make a Three.js scene: the sun rising over a calm sea, with light on the water. Record 20 seconds.', scene: 'sunrise', category: '3d-webgl', total: 20 },
    ],
  },
  {
    name: 'pixel-art', title: 'Pixel art', description: 'Example ranking: pixel art drawn as SVG from one prompt.', accent: '#C92A2A', creator: '@user3.demo',
    contenders: [
      { id: 'model-f', name: 'Model F', model: 'example/model-f', iface: 'api', strength: 0.3, hue: '#868E96' },
      { id: 'model-a', name: 'Model A', model: 'example/model-a', iface: 'api', settings: { effort: 'high' }, strength: 1.5, hue: '#ADB5BD', pelicanFrom: 'pelican/runs/pelican-bicycle/model-a/1/pelican.svg' },
      { id: 'model-h', name: 'Model H', model: 'example/model-h', iface: 'agent:example-agent@1.0', strength: 1.1, hue: '#94D82D', pelicanFrom: 'pelican/runs/pelican-bicycle/model-e/1/pelican.svg' },
    ],
    tests: [
      { id: 'pixel-castle', title: 'Pixel-art castle', prompt: 'Generate an SVG pixel-art castle on a 32×18 grid, with towers and flags.', scene: 'castle', category: 'svg', total: 0, svg: true },
      { id: 'pixel-ship', title: 'Pixel-art spaceship', prompt: 'Generate an SVG pixel-art spaceship flying among stars, on a 32×18 grid.', scene: 'ship', category: 'svg', total: 0, svg: true },
    ],
  },
];

const yaml = (r: R) => `# yaml-language-server: $schema=https://raw.githubusercontent.com/manuelpaulo/my-ai-leaderboard/main/packages/spec/schemas/ranking.schema.json
#
# EXAMPLE DATA for airankingaggregator.com. The models, the pictures and the
# votes are made up. The short videos are drawn scenes standing in for the
# screen recordings people post on X and YouTube.
spec: ranking/0.1
title: ${r.title}
description: "${r.description}"
author:
  name: "${r.creator}"
  x: "@example"
license:
  data: CC-BY-4.0
  artifacts: CC-BY-4.0
disclosures:
  early_access: []
  sponsored: false
  affiliation: null

contenders:
${r.contenders.map((c) => `  - id: ${c.id}\n    name: ${c.name}\n    model: ${c.model}\n    interface: ${c.iface}${c.settings ? `\n    settings: { ${Object.entries(c.settings).map(([k, v]) => `${k}: ${v}`).join(', ')} }` : ''}`).join('\n')}

tests:
${r.tests.map((t) => `  - id: ${t.id}\n    title: ${t.title}\n    prompt: prompts/${t.id}.md\n    category: ${t.category}\n    attempts: 1\n    selection: first`).join('\n')}
${r.pelican ? `  - use: canon/svg/pelican-bicycle@1   # "Generate an SVG of a pelican riding a bicycle" (Simon Willison)
    attempts: 1
    selection: first
` : ''}
criteria:
  - id: preference
    maps_to: canon/overall.preference

judging:
  mode: blind-pairwise
  repeat_pairs: 0.1
  pairs_per_session: 30

page:
  layout: leaderboard

theme:
  preset: gallery
  accent: "${r.accent}"
`;

/** PNG of a page with the local Chrome (CHROME_PATH). */
function screenshot(html: string, w = 640, h = 400): Buffer {
  const chrome = process.env.CHROME_PATH;
  if (!chrome) throw new Error('CHROME_PATH is needed to take the previews of the playable examples');
  const tmp = mkdtempSync(join(tmpdir(), 'play-'));
  try {
    writeFileSync(join(tmp, 'p.html'), html);
    execFileSync(chrome, ['--headless', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--force-device-scale-factor=1', `--window-size=${w},${h}`, `--screenshot=${join(tmp, 'p.png')}`, `file://${join(tmp, 'p.html')}`], { stdio: 'ignore', timeout: 30_000 });
    return readFileSync(join(tmp, 'p.png'));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

for (const r of RANKINGS) {
  const dir = join(ROOT, 'examples-src', r.name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(join(dir, 'prompts'), { recursive: true });
  writeFileSync(join(dir, 'ranking.yaml'), yaml(r));
  writeFileSync(join(dir, 'methodology.md'), `**This is example data.** The three models are made up. The pictures and videos are drawn scenes made for the example (the videos are drawn animations; the games really run), standing in for the screen recordings people post on X and YouTube. The votes are made up too.\n\nIt is here to show how the aggregator joins rankings: the pelican test links these models to the ones of the other example rankings.\n`);
  const rand = mulberry32([...r.name].reduce((h, ch) => h * 31 + ch.charCodeAt(0), 7) % 2147483647);
  const lines: string[] = [];
  let at = Date.parse('2026-12-05T20:00:00Z');
  // The ranking's own tests first (its cover shows the first test); the pelican, if any, last.
  const tests = [...r.tests.map((t) => {
    writeFileSync(join(dir, 'prompts', `${t.id}.md`), t.prompt + '\n');
    return { id: t.id, promptSha: sha(t.prompt), scene: t.scene, total: t.total, title: t.title, game: t.game as Game | undefined, svg: t.svg as boolean | undefined };
  }), ...(r.pelican ? [{ id: 'pelican-bicycle', promptSha: PELICAN_SHA, scene: '', total: 0, title: 'Pelican', game: undefined, svg: undefined }] : [])];
  for (const t of tests) {
    for (const c of r.contenders) {
      const folder = join(dir, 'runs', t.id, c.id, '1');
      mkdirSync(folder, { recursive: true });
      let file: string;
      let body: string | Buffer;
      let alt: string;
      if (t.game) {
        // A game that really runs, served by this site under the example's folder, with a screenshot as preview.
        const look = { title: `${t.title} by ${c.name}`, level: (c.strength >= 1.5 ? 2 : c.strength >= 0.8 ? 1 : 0) as 0 | 1 | 2, hue: c.hue };
        mkdirSync(join(dir, 'play'), { recursive: true });
        const game = GAMES[t.game];
        writeFileSync(join(dir, 'play', `${t.id}-${c.id}.html`), game(look));
        const png = screenshot(game({ ...look, shot: true }));
        writeFileSync(join(folder, 'preview.png'), png);
        alt = `Screenshot of ${t.title.replace(/ you can play$/, '').toLowerCase()} by ${c.name} (example).`;
        const run = { $schema: RUN_SCHEMA, test: t.id, contender: c.id, attempt: 1, status: 'ok', started_at: '2026-12-05T18:00:00Z', prompt_sha256: t.promptSha, artifacts: [{ type: 'link', url: `https://airankingaggregator.com/examples/${r.name}/play/${t.id}-${c.id}.html`, platform: 'other', playable: true, preview: { path: 'preview.png', sha256: sha(png) }, title: `Play ${c.name}'s ${t.title.replace(/ you can play$/, '').toLowerCase()}`, alt }], latency_s: Math.round(20 + rand() * 90), evidence: { level: 'N0' }, recorded_by: `template:${r.name}` };
        writeFileSync(join(folder, 'run.json'), JSON.stringify(run, null, 2) + '\n');
        continue;
      }
      if (!t.scene && !c.pelicanFrom) {
        // No pelican: the attempt failed, as Model F's does in the template. Failures are results too.
        const run = { $schema: RUN_SCHEMA, test: t.id, contender: c.id, attempt: 1, status: 'failed', started_at: '2026-12-05T18:00:00Z', prompt_sha256: t.promptSha, artifacts: [], latency_s: Math.round(200 + rand() * 200), note: 'ran out of tokens without an SVG', evidence: { level: 'N0' }, recorded_by: `template:${r.name}` };
        writeFileSync(join(folder, 'run.json'), JSON.stringify(run, null, 2) + '\n');
        continue;
      }
      if (!t.scene) {
        file = 'pelican.svg';
        body = readFileSync(join(FRAMEWORK, 'examples', c.pelicanFrom!));
        alt = `A pelican on a bicycle, by ${c.name} (example picture).`;
      } else if (t.svg) {
        const q = Math.max(0, Math.min(1, (c.strength + 0.2) / 2));
        file = 'result.svg';
        body = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 270">${scenes[t.scene]!(q, c.hue)}</svg>\n`;
        alt = `${t.title}, drawn as SVG by ${c.name} (example picture).`;
      } else {
        const q = Math.max(0, Math.min(1, (c.strength + 0.2) / 2));
        const v = await sceneVideo((time) => scenes[t.scene]!(q, c.hue, time));
        writeFileSync(join(folder, 'poster.jpg'), v.poster);
        writeFileSync(join(folder, 'recording.mp4'), v.mp4);
        alt = `A short made-up video: ${t.title.toLowerCase()}, by ${c.name} (example).`;
        const run = { $schema: RUN_SCHEMA, test: t.id, contender: c.id, attempt: 1, status: 'ok', started_at: '2026-12-05T18:00:00Z', prompt_sha256: t.promptSha, artifacts: [{ type: 'video', path: 'recording.mp4', sha256: sha(v.mp4), poster: 'poster.jpg', alt }], latency_s: Math.round(20 + rand() * 90), evidence: { level: 'N0' }, recorded_by: `template:${r.name}` };
        writeFileSync(join(folder, 'run.json'), JSON.stringify(run, null, 2) + '\n');
        continue;
      }
      writeFileSync(join(folder, file), body);
      const run = { $schema: RUN_SCHEMA, test: t.id, contender: c.id, attempt: 1, status: 'ok', started_at: '2026-12-05T18:00:00Z', prompt_sha256: t.promptSha, artifacts: [{ type: 'svg', path: file, sha256: sha(body), alt }], latency_s: Math.round(20 + rand() * 90), evidence: { level: 'N0' }, recorded_by: `template:${r.name}` };
      writeFileSync(join(folder, 'run.json'), JSON.stringify(run, null, 2) + '\n');
    }
    // Made-up blind votes from the strengths above: each pair twice.
    // Failed attempts are not voted on: they lose to every valid attempt anyway.
    const ids = r.contenders.filter((c) => t.scene || t.game || c.pelicanFrom).map((c) => c.id).sort();
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++)
        for (let k = 0; k < 2; k++) {
          const sa = r.contenders.find((c) => c.id === ids[i])!.strength;
          const sb = r.contenders.find((c) => c.id === ids[j])!.strength;
          const pa = 1 / (1 + Math.exp(sb - sa));
          const u = rand();
          const winner = Math.abs(u - pa) < 0.05 ? 'tie' : u < pa ? 'a' : 'b';
          at += 11000;
          lines.push(JSON.stringify({ type: 'pair', test: t.id, criterion: 'preference', judge: 'sample:template', a: `${ids[i]}#1`, b: `${ids[j]}#1`, winner, blind: !t.game, left: rand() < 0.5 ? 'a' : 'b', session: 'example-1', at: new Date(at).toISOString().replace('.000', '') }));
        }
  }
  writeFileSync(join(dir, 'judgments.jsonl'), lines.join('\n') + '\n');
  console.log(`wrote examples-src/${r.name}: ${r.contenders.length} contenders, ${tests.length} tests, ${lines.length} votes`);
}
await browser?.close();
