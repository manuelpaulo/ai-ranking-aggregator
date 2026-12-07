// The page around each small example game: one HTML file, no network, a 640×400
// canvas. Three quality levels stand in for three made-up models. Example data.
export interface GameLook {
  title: string;
  /** 0 = rough, 1 = middling, 2 = polished. */
  level: 0 | 1 | 2;
  hue: string;
  /** Only the canvas, for the preview screenshot. */
  shot?: boolean;
}

export function gamePage(o: GameLook, g: { aria: string; help: string; roughHelp: string; script: string }): string {
  const polished = o.level === 2;
  const rough = o.level === 0;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="robots" content="noindex">
<title>${o.title} (example)</title>
<style>
html,body{margin:0;height:100%;background:${polished ? '#0B1020' : rough ? '#000' : '#14171F'};color:#fff;font:14px/1.4 system-ui,sans-serif;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:10px}
canvas{max-width:100vw;max-height:80vh;touch-action:none;${polished ? 'box-shadow:0 0 0 2px #2A3150,0 20px 60px rgba(0,0,0,.5);border-radius:6px' : ''}}
p{margin:0;color:#9AA3B5;text-align:center;padding:0 12px}
${o.shot ? 'p{display:none}canvas{width:100vw;height:100vh;max-height:none;box-shadow:none;border-radius:0}' : ''}
</style>
</head>
<body>
<canvas id="c" width="640" height="400" aria-label="${g.aria}"></canvas>
<p>${rough ? g.roughHelp : g.help}</p>
<p>Example data for airankingaggregator.com: a made-up model's game, written to show what a playable result is.</p>
<script>
let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const c=document.getElementById('c'),x=c.getContext('2d'),W=640,H=400;
const LEVEL=${o.level},HUE='${o.hue}',keys={};
addEventListener('keydown',e=>{keys[e.key]=true;if(e.key.startsWith('Arrow')||e.key===' ')e.preventDefault()});
addEventListener('keyup',e=>{keys[e.key]=false});
function pos(e){const b=c.getBoundingClientRect();const p=e.touches?e.touches[0]:e;return{x:(p.clientX-b.left)*W/b.width,y:(p.clientY-b.top)*H/b.height}}
function banner(t,s){x.fillStyle='rgba(0,0,0,.6)';x.fillRect(0,0,W,H);x.fillStyle='#fff';x.textAlign='center';x.font='700 32px system-ui';x.fillText(t,W/2,H/2);x.font='16px system-ui';x.fillText(s,W/2,H/2+30);x.textAlign='left'}
function bg(){x.fillStyle=LEVEL===2?'#0B1020':'#000';x.fillRect(0,0,W,H);if(LEVEL===2){x.strokeStyle='rgba(255,255,255,.04)';for(let i=0;i<W;i+=32){x.beginPath();x.moveTo(i,0);x.lineTo(i,H);x.stroke()}}}
function rect(px,py,w,h,r){if(LEVEL===2){x.beginPath();x.roundRect(px,py,w,h,r);x.fill()}else x.fillRect(px,py,w,h)}
${g.script}
</script>
</body>
</html>
`;
}
