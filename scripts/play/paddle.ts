// Paddle duel: you against the computer, first to 5. Example data.
import { gamePage, type GameLook } from './common.ts';

export const paddleHtml = (o: GameLook) => gamePage(o, {
  aria: 'Paddle duel: move your paddle with the arrow keys, the mouse or a finger',
  help: 'Up and down arrows, mouse or touch to move · R to restart · first to 5 wins',
  roughHelp: 'up/down arrows',
  script: `
let me,cpu,ball,sc,over;
function reset(){me={y:H/2-40};cpu={y:H/2-40};sc=[0,0];over=false;serve(1)}
function serve(d){ball={x:W/2,y:H/2,vx:4*d,vy:(rnd()-.5)*5}}
const PH=LEVEL===0?60:80;
c.addEventListener('mousemove',e=>{if(LEVEL>0)me.y=Math.max(0,Math.min(H-PH,pos(e).y-PH/2))});
c.addEventListener('touchmove',e=>{me.y=Math.max(0,Math.min(H-PH,pos(e).y-PH/2));e.preventDefault()},{passive:false});
c.addEventListener('click',()=>{if(over)reset()});
addEventListener('keydown',e=>{if(e.key==='r'||e.key==='R')reset()});
function step(auto){
  if(over)return;
  if(keys.ArrowUp)me.y=Math.max(0,me.y-7);if(keys.ArrowDown)me.y=Math.min(H-PH,me.y+7);
  if(auto)me.y+=Math.max(-6,Math.min(6,ball.y-PH/2-me.y));
  cpu.y+=Math.max(-(3+LEVEL),Math.min(3+LEVEL,ball.y-PH/2-cpu.y));
  ball.x+=ball.vx;ball.y+=ball.vy;
  if(ball.y<6||ball.y>H-6)ball.vy*=-1;
  if(ball.vx<0&&ball.x<34&&ball.x>20&&ball.y>me.y&&ball.y<me.y+PH){ball.vx=-ball.vx*1.05;ball.vy=(ball.y-me.y-PH/2)/8}
  if(ball.vx>0&&ball.x>W-34&&ball.x<W-20&&ball.y>cpu.y&&ball.y<cpu.y+PH){ball.vx=-ball.vx*1.05;ball.vy=(ball.y-cpu.y-PH/2)/8}
  if(ball.x<0){sc[1]++;serve(1)}if(ball.x>W){sc[0]++;serve(-1)}
  if(sc[0]>=5||sc[1]>=5)over=true;
}
function draw(){
  bg();x.fillStyle=LEVEL===2?'#2A3150':'#444';for(let y=0;y<H;y+=24)x.fillRect(W/2-2,y,4,12);
  x.fillStyle=LEVEL===2?'#E9ECF5':HUE;rect(20,me.y,12,PH,6);x.fillStyle=LEVEL===0?HUE:'#FF6B6B';rect(W-32,cpu.y,12,PH,6);
  x.fillStyle='#fff';x.beginPath();x.arc(ball.x,ball.y,LEVEL===0?5:7,0,7);x.fill();
  if(LEVEL>0){x.font=(LEVEL===2?'700 ':'')+'36px system-ui';x.fillStyle='#CED4DA';x.textAlign='center';x.fillText(sc[0],W/2-60,50);x.fillText(sc[1],W/2+60,50);x.textAlign='left'}
  if(over)banner(sc[0]>sc[1]?'You win!':'The computer wins','Click or press R to play again');
}
reset();for(let i=0;i<(LEVEL===2?260:180);i++)step(true);
(function loop(){step(false);draw();requestAnimationFrame(loop)})();`,
});
