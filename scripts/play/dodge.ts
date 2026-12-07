// Asteroid dodge: move left and right, dodge the falling rocks. Example data.
import { gamePage, type GameLook } from './common.ts';

export const dodgeHtml = (o: GameLook) => gamePage(o, {
  aria: 'Asteroid dodge: move the ship with the arrow keys, the mouse or a finger',
  help: 'Left and right arrows, mouse or touch to move · R to restart',
  roughHelp: 'left/right arrows',
  script: `
let s,rocks,t,over,stars=[];
for(let i=0;i<60;i++)stars.push({x:rnd()*W,y:rnd()*H,v:.5+rnd()*2});
function reset(){s={x:W/2};rocks=[];t=0;over=false}
c.addEventListener('mousemove',e=>{if(LEVEL>0)s.x=Math.max(16,Math.min(W-16,pos(e).x))});
c.addEventListener('touchmove',e=>{s.x=Math.max(16,Math.min(W-16,pos(e).x));e.preventDefault()},{passive:false});
c.addEventListener('click',()=>{if(over)reset()});addEventListener('keydown',e=>{if(e.key==='r'||e.key==='R')reset()});
function step(auto){
  if(over)return;t++;
  if(keys.ArrowLeft)s.x=Math.max(16,s.x-7);if(keys.ArrowRight)s.x=Math.min(W-16,s.x+7);
  if(t%Math.max(8,22-Math.floor(t/300))===0)rocks.push({x:rnd()*W,y:-20,r:10+rnd()*(LEVEL===0?10:18),v:2+rnd()*2+t/900,a:rnd()*6});
  for(const r of rocks){r.y+=r.v;r.a+=.03}rocks=rocks.filter(r=>r.y<H+40);
  if(auto){const near=rocks.filter(r=>r.y>H-160&&Math.abs(r.x-s.x)<r.r+30);if(near.length)s.x+=near[0].x>s.x?-6:6;s.x=Math.max(16,Math.min(W-16,s.x))}
  if(!auto)for(const r of rocks)if(Math.hypot(r.x-s.x,r.y-(H-40))<r.r+12)over=true;
  for(const st of stars){st.y+=st.v;if(st.y>H)st.y=0}
}
function draw(){
  bg();if(LEVEL>0){x.fillStyle='#fff';for(const st of stars){x.globalAlpha=st.v/3;x.fillRect(st.x,st.y,2,2)}x.globalAlpha=1}
  for(const r of rocks){x.fillStyle=LEVEL===2?'#8D7B68':'#888';x.beginPath();for(let i=0;i<(LEVEL===0?4:8);i++){const a=r.a+i/(LEVEL===0?4:8)*6.28,rr=r.r*(LEVEL===2?(.8+.2*Math.sin(i*3)):1);x.lineTo(r.x+Math.cos(a)*rr,r.y+Math.sin(a)*rr)}x.fill()}
  x.fillStyle=LEVEL===2?'#E9ECF5':HUE;x.beginPath();x.moveTo(s.x,H-58);x.lineTo(s.x-14,H-28);x.lineTo(s.x+14,H-28);x.fill();
  if(LEVEL===2){x.fillStyle='#FF922B';x.fillRect(s.x-5,H-28,10,4+Math.random()*6)}
  if(LEVEL>0){x.font=(LEVEL===2?'600 ':'')+'16px system-ui';x.fillStyle='#CED4DA';x.fillText('Time '+(t/60).toFixed(1)+' s',16,28)}
  if(over)banner('Hit after '+(t/60).toFixed(1)+' s','Click or press R to try again');
}
reset();for(let i=0;i<(LEVEL===2?320:200);i++)step(true);
rocks=rocks.filter(r=>r.y<H-150);// no rock on the ship when play starts
(function loop(){step(false);draw();requestAnimationFrame(loop)})();`,
});
