import {clamp,loop,reduced,smooth} from './ui.js';

const W=720,H=500;
// Reuse the orbit and the physical LCD plane of the rendered model. Keep the
// perspective divisor in the CSS matrix so the far edge can recede naturally.
function screenMatrix(index,left,top,w,h){
 const t=(index-221)/109, s=(a,b)=>smooth(a,b,t);
 const a=.415+3.095*s(0,.763)-.369*s(.672,.905);
 const b=.106+.167*Math.sin(t*Math.PI*2.7)*(1-s(.43,.85))-.132*s(.52,.86);
 const ox=.438-.39*s(.13,.54)+.411*s(.61,.955);
 const oy=.01+1.62*s(.065,.51)+1.768*s(.63,.981);
 const oz=1.65+.061*s(0,.4)+1.417*s(.61,.972);
 const d=11.3+4*s(0,.49)-10.85*s(.598,1);
 const focal=w*d/(5.1+6.6*s(0,.316)-3.4*s(.32,.663)-7.56*s(.665,1));
 const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
 function project(x,z){
  x-=ox;z-=oz;
  const y=3.041-oy,forward=sa*x-ca*y,depth=d-forward*cb-z*sb;
  return [(left+w/2)*depth+focal*(ca*x+sa*y),(top+h/2)*depth-focal*(cb*z-forward*sb),0,depth];
 }
 const p=project(2,2.214),right=project(-.653,2.214),bottom=project(2,.365);
 const axis=(q,length)=>q.map((v,i)=>(v-p[i])/length/p[3]);
 return 'matrix3d('+[...axis(right,W),...axis(bottom,H),0,0,1,0,...p.map(v=>v/p[3])].join(',')+')';
}

// A separate monitor surface keeps the 3D sequence idle while the shot moves.
export function liveView(film){
 const lcd=document.createElement('canvas'),ctx=lcd.getContext('2d',{alpha:false});
 lcd.width=W;lcd.height=H;lcd.hidden=true;lcd.className='live-view';
 lcd.setAttribute('aria-hidden','true');
 film.after(lcd);
 let photo,active=false,last=-1,phase=0,compact=false,index=0;
 let fx=.5,fy=.415,touched=0,auto=true;
 const layer=document.createElement('canvas');
 layer.width=W;layer.height=H;
 const hud=layer.getContext('2d');
 function markings(){
  const c=hud;
  c.clearRect(0,0,W,H);
  c.beginPath();
  for(let i=1;i<=2;i++){
   c.moveTo(W*i/3,41);c.lineTo(W*i/3,H-52);
   c.moveTo(0,H*i/3);c.lineTo(W,H*i/3);
  }
  c.strokeStyle='#140d0877';c.lineWidth=3;c.stroke();
  c.strokeStyle='#ffffffaa';c.lineWidth=1.5;c.stroke();
  c.fillStyle='#070907e8';c.fillRect(0,0,W,44);c.fillRect(0,H-52,W,52);
  function text(str,x,y,size,color='#fffcf6'){
   c.font='600 '+size+'px Arial,sans-serif';c.fillStyle=color;c.fillText(str,x,y)
  }
  text('M',16,33,31);
  text('AF-C',69,32,compact?29:25);
  text(compact?'RAW':'RAW+J',168,32,compact?29:24);
  text('3:2',285,32,24);text('24M',342,32,24);
  text('[ 642 ]',442,32,24);
  text('86%',569,32,25);
  c.strokeStyle='#fff';c.lineWidth=3;c.strokeRect(636,11,57,22);
  c.fillStyle='#fff';c.fillRect(696,16,5,12);c.fillRect(641,16,41,12);
  c.fillStyle='#110d079c';c.fillRect(12,61,73,34);text('AWB',20,86,23);
  if(!compact){
   c.fillStyle='#110d079c';c.fillRect(12,100,73,34);text('DRO',21,125,22);
   // Multi-zone metering icon.
   c.strokeRect(17,149,48,31);c.beginPath();c.arc(41,164.5,9,0,2*Math.PI);c.stroke();
   c.beginPath();c.arc(41,164.5,3,0,2*Math.PI);c.fillStyle='#fff';c.fill();
  }
  const size=compact?33:30;
  text('1/250',20,484,size);text('F5.6',146,484,size);
  text('ISO 100',W-153,484,size);
  for(let i=-9;i<=9;i++){
   const h=i%3?5:12;c.fillRect(376+i*10,473-h,2,h);
  }
  text('−',257,479,21);text('+',478,479,21);
  c.fillStyle='#ffd172';c.beginPath();c.moveTo(377,475);c.lineTo(369,487);c.lineTo(385,487);c.fill();
  const reflection=c.createLinearGradient(0,0,W*.45,H);
  reflection.addColorStop(0,'#f3f5ff24');reflection.addColorStop(.46,'#ffefe900');
  reflection.addColorStop(1,'#0e122326');c.fillStyle=reflection;c.fillRect(0,0,W,H);
 }
 function draw(now){
  if(!active||!photo?.naturalWidth)return;
  if(!reduced.matches&&last>=0)phase+=clamp((now-last)/1000,0,.1);
  last=now;
  const t=reduced.matches?0:phase;
  const focus=reduced.matches?1:smooth(0,.43,t-touched);
  const scale=Math.max(W/photo.naturalWidth,H/photo.naturalHeight)*(1.13+.045*Math.sin(t*.83)+.025*(1-focus));
  const w=photo.naturalWidth*scale,h=photo.naturalHeight*scale;
  const dx=(W-w)*.5+W*.033*Math.sin(t*.72+.5)+W*.032*Math.sin((index-287)*.092);
  const dy=(H-h)*.5+H*.027*Math.sin(t*.91)+H*.018*Math.cos((index-278)*.14);
  ctx.drawImage(photo,dx,dy,w,h);
  ctx.drawImage(layer,0,0);
  // A tap moves the autofocus area. Leave the picture attached to the sensor.
  const x=auto?W*.5+dx-(W-w)*.5:fx*W;
  const y=auto?H*.43+dy-(H-h)*.5:fy*H;
  const r=compact?48:38;
  ctx.lineWidth=compact?5:4;ctx.strokeStyle=focus<1?'#fff':'#78ff9e';
  ctx.beginPath();
  for(const u of [-1,1])for(const v of [-1,1]){
   const w=r+18*(1-focus),h=w*.74;
   ctx.moveTo(x+u*(w-17),y+v*h);ctx.lineTo(x+u*w,y+v*h);ctx.lineTo(x+u*w,y+v*(h-15));
  }
  ctx.stroke();
  ctx.fillStyle=ctx.strokeStyle;ctx.fillRect(x-2,y-2,4,4);
  ctx.beginPath();ctx.arc(531,473,8,0,Math.PI*2);ctx.fill();
 }
 lcd.addEventListener('click',event=>{
  auto=false;touched=phase;
  fx=clamp(event.offsetX/W,.11,.89);fy=clamp(event.offsetY/H,.21,.78);
  draw(performance.now());
 });
 const schedule=loop(film,(_,seconds)=>{
  if(seconds*1000-last>=1000/25)draw(seconds*1000);
 },()=>active);
 function refresh(){draw(performance.now())}
 return (frame,image,left,top,w,h,isCompact)=>{
  const enabled=frame>271&&frame<308;
  if(enabled!==active){
   active=enabled;lcd.hidden=!active;last=-1;auto=true;
   schedule();
  }
  if(!active)return;
  if(image!==photo||compact!==isCompact){
   photo?.removeEventListener('load',refresh);
   photo=image;compact=isCompact;markings();
   photo?.addEventListener('load',refresh);
  }
  index=frame;
  lcd.style.transform=screenMatrix(index,left,top,w,h);
  const power=smooth(271,277,index)*(1-smooth(302,308,index));
  lcd.style.opacity=power;
  lcd.style.pointerEvents=power>.7?'auto':'none';
  if(last<0||reduced.matches||performance.now()-last>40)refresh();
 };
}
