// Memory match: turn two cards at a time and find the pairs. Example data.
import { gamePage, type GameLook } from './common.ts';

export const memoryHtml = (o: GameLook) => gamePage(o, {
  aria: 'Memory match: click or tap two cards to turn them and find the pairs',
  help: 'Click or tap two cards to find a pair · R to restart',
  roughHelp: 'click two cards',
  script: `
const SH=['circle','square','triangle','diamond','star','ring','cross','bar'];
const COL=LEVEL===2?['#FF6B6B','#FFA94D','#FFD43B','#69DB7C','#4DABF7','#9775FA','#F783AC','#63E6BE']:Array(8).fill(HUE);
let cards,open,moves,found,wait;
function reset(){const d=[...Array(8).keys(),...Array(8).keys()];for(let i=d.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[d[i],d[j]]=[d[j],d[i]]}
  cards=d.map((k,i)=>({k,x:80+(i%4)*125,y:30+Math.floor(i/4)*90,up:false,done:false}));open=[];moves=0;found=0;wait=0}
function hit(px,py){return cards.find(cd=>px>cd.x&&px<cd.x+110&&py>cd.y&&py<cd.y+80)}
function pick(cd){if(!cd||cd.up||cd.done||wait)return;cd.up=true;open.push(cd);if(open.length===2){moves++;if(open[0].k===open[1].k){open.forEach(q=>q.done=true);found++;open=[]}else wait=LEVEL===0?60:40}}
c.addEventListener('click',e=>{if(found===8)return reset();const p=pos(e);pick(hit(p.x,p.y))});
addEventListener('keydown',e=>{if(e.key==='r'||e.key==='R')reset()});
function shape(k,cx,cy,col){x.fillStyle=col;x.strokeStyle=col;x.lineWidth=5;x.beginPath();const s=SH[k];
  if(s==='circle')x.arc(cx,cy,18,0,7);else if(s==='square')x.rect(cx-16,cy-16,32,32);else if(s==='triangle'){x.moveTo(cx,cy-20);x.lineTo(cx+20,cy+16);x.lineTo(cx-20,cy+16)}
  else if(s==='diamond'){x.moveTo(cx,cy-22);x.lineTo(cx+18,cy);x.lineTo(cx,cy+22);x.lineTo(cx-18,cy)}else if(s==='star'){for(let i=0;i<10;i++){const a=i*Math.PI/5-Math.PI/2,r=i%2?9:22;x.lineTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r)}}
  if(s==='ring'){x.arc(cx,cy,16,0,7);x.stroke();return}if(s==='cross'){x.moveTo(cx-16,cy-16);x.lineTo(cx+16,cy+16);x.moveTo(cx+16,cy-16);x.lineTo(cx-16,cy+16);x.stroke();return}if(s==='bar'){x.rect(cx-22,cy-7,44,14)}x.fill()}
function step(){if(wait&&--wait===0){open.forEach(q=>q.up=false);open=[]}}
function draw(){
  bg();for(const cd of cards){x.fillStyle=cd.up||cd.done?(LEVEL===2?'#1C2340':'#222'):(LEVEL===2?'#2F3A66':HUE);rect(cd.x,cd.y,110,80,10);
    if(cd.up||cd.done){x.globalAlpha=cd.done&&LEVEL===2?.55:1;shape(cd.k,cd.x+55,cd.y+40,COL[cd.k]);x.globalAlpha=1}else if(LEVEL===2){x.fillStyle='rgba(255,255,255,.08)';x.fillRect(cd.x+10,cd.y+10,90,60)}}
  if(LEVEL>0){x.font=(LEVEL===2?'600 ':'')+'15px system-ui';x.fillStyle='#CED4DA';x.fillText('Moves '+moves+' · Pairs '+found+'/8',16,392)}
  if(found===8)banner('All pairs in '+moves+' moves','Click or press R to play again');
}
reset();
// A game in progress: a few pairs already found and one card turned.
for(const k of (LEVEL===2?[0,3,5]:[1,4]))cards.filter(cd=>cd.k===k).forEach(cd=>{cd.up=cd.done=true});found=LEVEL===2?3:2;moves=LEVEL===2?7:9;cards.find(cd=>!cd.done).up=true;open=[cards.find(cd=>cd.up&&!cd.done)];
(function loop(){step();draw();requestAnimationFrame(loop)})();`,
});
