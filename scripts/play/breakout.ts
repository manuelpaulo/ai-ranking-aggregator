// A small Breakout in one HTML file, written for the example ranking "One-file
// browser games". Three quality levels stand in for three made-up models, so
// visitors can try what a "playable result" is. Example data, not real output.
export interface BreakoutLook {
  title: string;
  /** 0 = rough, 1 = middling, 2 = polished. */
  level: 0 | 1 | 2;
  hue: string;
  /** Only the canvas, for the preview screenshot. */
  shot?: boolean;
}

export function breakoutHtml(o: BreakoutLook): string {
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
<canvas id="c" width="640" height="400" aria-label="Breakout game: move the paddle with the arrow keys, the mouse or a finger"></canvas>
<p>${rough ? 'arrows to move' : 'Arrow keys, mouse or touch to move · Space to pause · R to restart'}</p>
<p>Example data for airankingaggregator.com: a made-up model's game, written to show what a playable result is.</p>
<script>
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const c=document.getElementById('c'),x=c.getContext('2d'),W=640,H=400;
const LEVEL=${o.level},HUE='${o.hue}';
const COLORS=LEVEL===2?['#FF6B6B','#FFA94D','#FFD43B','#69DB7C','#4DABF7','#9775FA']:LEVEL===1?[HUE,HUE,'#ADB5BD','#ADB5BD']:['#FFFFFF'];
const ROWS=COLORS.length===1?4:COLORS.length,COLS=LEVEL===0?8:10;
let bricks,ball,pad,score,lives,paused,over,parts=[],keys={};
function reset(){
  bricks=[];const bw=(W-40)/COLS;
  for(let r=0;r<ROWS;r++)for(let i=0;i<COLS;i++)bricks.push({x:20+i*bw+2,y:50+r*20,w:bw-4,h:16,c:COLORS[r%COLORS.length],on:true});
  pad={x:W/2-45,w:LEVEL===0?70:90,h:12};score=0;lives=3;over=false;paused=false;serve();
}
function serve(){ball={x:W/2,y:H-60,vx:(rnd()<.5?-1:1)*3,vy:-4,r:LEVEL===0?5:7};}
addEventListener('keydown',e=>{keys[e.key]=true;if(LEVEL>0&&e.key===' '){paused=!paused;e.preventDefault()}if(LEVEL>0&&(e.key==='r'||e.key==='R'))reset();if(e.key.startsWith('Arrow'))e.preventDefault()});
addEventListener('keyup',e=>{keys[e.key]=false});
function point(e){const b=c.getBoundingClientRect();const p=e.touches?e.touches[0]:e;pad.x=Math.max(0,Math.min(W-pad.w,(p.clientX-b.left)*W/b.width-pad.w/2));}
if(LEVEL>0){c.addEventListener('mousemove',point);c.addEventListener('touchmove',e=>{point(e);e.preventDefault()},{passive:false});c.addEventListener('click',()=>{if(over)reset()});}
function step(){
  if(paused||over)return;
  if(keys.ArrowLeft)pad.x=Math.max(0,pad.x-7);if(keys.ArrowRight)pad.x=Math.min(W-pad.w,pad.x+7);
  ball.x+=ball.vx;ball.y+=ball.vy;
  if(ball.x<ball.r||ball.x>W-ball.r)ball.vx*=-1;if(ball.y<ball.r)ball.vy*=-1;
  const py=H-30;
  if(ball.vy>0&&ball.y+ball.r>=py&&ball.y+ball.r<=py+pad.h+6&&ball.x>pad.x&&ball.x<pad.x+pad.w){
    ball.vy*=-1;if(LEVEL>0)ball.vx=((ball.x-(pad.x+pad.w/2))/(pad.w/2))*5;
  }
  if(ball.y>H+20){lives--;if(lives<=0&&LEVEL>0)over=true;else serve();}
  for(const b of bricks)if(b.on&&ball.x>b.x&&ball.x<b.x+b.w&&ball.y-ball.r<b.y+b.h&&ball.y+ball.r>b.y){
    b.on=false;ball.vy*=-1;score+=10;
    if(LEVEL===2)for(let i=0;i<10;i++)parts.push({x:ball.x,y:ball.y,vx:(rnd()-.5)*5,vy:(rnd()-.5)*5,t:30,c:b.c});
    break;
  }
  if(LEVEL>0&&bricks.every(b=>!b.on)){over=true;}
  parts=parts.filter(p=>(p.x+=p.vx,p.y+=p.vy,--p.t>0));
}
function draw(){
  x.fillStyle=LEVEL===2?'#0B1020':'#000';x.fillRect(0,0,W,H);
  if(LEVEL===2){x.strokeStyle='rgba(255,255,255,.04)';for(let i=0;i<W;i+=32){x.beginPath();x.moveTo(i,0);x.lineTo(i,H);x.stroke()}}
  for(const b of bricks)if(b.on){x.fillStyle=b.c;if(LEVEL===2){x.beginPath();x.roundRect(b.x,b.y,b.w,b.h,4);x.fill()}else x.fillRect(b.x,b.y,b.w,b.h)}
  for(const p of parts){x.globalAlpha=p.t/30;x.fillStyle=p.c;x.fillRect(p.x,p.y,3,3)}x.globalAlpha=1;
  x.fillStyle=LEVEL===2?'#E9ECF5':HUE;
  if(LEVEL===2){x.beginPath();x.roundRect(pad.x,H-30,pad.w,pad.h,6);x.fill()}else x.fillRect(pad.x,H-30,pad.w,pad.h);
  x.fillStyle='#fff';x.beginPath();x.arc(ball.x,ball.y,ball.r,0,7);x.fill();
  if(LEVEL>0){x.font=(LEVEL===2?'600 ':'')+'16px system-ui';x.fillStyle='#CED4DA';x.fillText('Score '+score,16,28);x.textAlign='right';x.fillText((LEVEL===2?'♥ '.repeat(Math.max(lives,0)):'Lives '+lives),W-16,28);x.textAlign='left';}
  if(paused||over){x.fillStyle='rgba(0,0,0,.6)';x.fillRect(0,0,W,H);x.fillStyle='#fff';x.font='700 32px system-ui';x.textAlign='center';x.fillText(over?(bricks.every(b=>!b.on)?'You win!':'Game over'):'Paused',W/2,H/2);x.font='16px system-ui';x.fillText(over?'Click or press R to play again':'Space to go on',W/2,H/2+30);x.textAlign='left'}
}
function loop(){step();draw();requestAnimationFrame(loop)}
reset();
// A few frames in, so the first screenshot shows a game in progress.
for(let i=0;i<${o.level === 2 ? 140 : 90};i++){step();if(ball.y>H-60&&ball.vy>0)pad.x=Math.max(0,Math.min(W-pad.w,ball.x-pad.w/2))}
loop();
</script>
</body>
</html>
`;
}
