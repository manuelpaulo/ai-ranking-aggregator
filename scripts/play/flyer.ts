// Cave flyer: hold to rise, let go to fall, stay clear of the walls. Example data.
import { gamePage, type GameLook } from './common.ts';

export const flyerHtml = (o: GameLook) => gamePage(o, {
  aria: 'Cave flyer: hold the space bar, the mouse button or a finger to rise',
  help: 'Hold Space, the mouse button or a finger to rise · R to restart',
  roughHelp: 'hold space',
  script: `
let p,dist,over,hold=false,trail=[];
const GAP=LEVEL===0?150:LEVEL===1?140:130;
const mid=d=>H/2+Math.sin(d/180)*70+Math.sin(d/67)*30;
function reset(){p={y:mid(120),v:0};dist=0;over=false;trail=[]}
addEventListener('keydown',e=>{if(e.key===' ')hold=true;if(e.key==='r'||e.key==='R')reset()});
addEventListener('keyup',e=>{if(e.key===' ')hold=false});
c.addEventListener('mousedown',()=>{if(over)reset();hold=true});addEventListener('mouseup',()=>hold=false);
c.addEventListener('touchstart',e=>{if(over)reset();hold=true;e.preventDefault()},{passive:false});addEventListener('touchend',()=>hold=false);
function step(auto){
  if(over)return;
  const up=auto?p.y+p.v*8>mid(dist+150):hold;
  p.v+=up?-0.45:0.4;p.v=Math.max(-6,Math.min(6,p.v));p.y+=p.v;dist+=4;
  if(LEVEL===2){trail.push(p.y);if(trail.length>30)trail.shift()}
  const m=mid(dist+120);if(!auto&&(p.y<m-GAP/2+6||p.y>m+GAP/2-6))over=true;
}
function draw(){
  bg();x.fillStyle=LEVEL===2?'#3B2F5C':HUE;
  for(let i=0;i<=W;i+=8){const m=mid(dist+i);x.fillRect(i,0,8,m-GAP/2);x.fillRect(i,m+GAP/2,8,H)}
  if(LEVEL===2){x.strokeStyle='rgba(255,212,59,.5)';x.lineWidth=3;x.beginPath();trail.forEach((y,i)=>x.lineTo(120-(trail.length-i)*4,y));x.stroke()}
  x.fillStyle='#FFD43B';rect(110,p.y-8,26,16,8);x.fillStyle='#0B1020';x.fillRect(128,p.y-4,4,4);
  if(LEVEL>0){x.font=(LEVEL===2?'600 ':'')+'16px system-ui';x.fillStyle='#CED4DA';x.fillText(Math.floor(dist/10)+' m',16,28)}
  if(over)banner('Crashed at '+Math.floor(dist/10)+' m','Click or press R to fly again');
}
reset();for(let i=0;i<(LEVEL===2?200:120);i++)step(true);
p.y=mid(dist+120);p.v=0;// start in the middle of the cave
(function loop(){step(false);draw();requestAnimationFrame(loop)})();`,
});
