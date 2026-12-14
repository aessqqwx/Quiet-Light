import {$,$$,loop,clamp,smooth,reduced} from './ui.js';
import {pointer} from './motion.js';
function vector(a,b){const x=b.x-a.x,y=b.y-a.y,d=Math.hypot(x,y)||1;return{x:x/d,y:y/d,d}}
function inset(points,pad){
 return points.map((b,i)=>{
   const a=vector(points[(i+points.length-1)%points.length],b),c=vector(b,points[(i+1)%points.length]);
   const f=pad/Math.max(.18,1+a.x*c.x+a.y*c.y);
   return {x:b.x-(a.y+c.y)*f,y:b.y+(a.x+c.x)*f}
 })
}
function round(points,r){
 return points.map((b,i)=>{
   const a=vector(b,points[(i+points.length-1)%points.length]),c=vector(b,points[(i+1)%points.length]);
   const l=Math.min(r,a.d*.32,c.d*.32);
   return [b.x+a.x*l,b.y+a.y*l,b.x,b.y,b.x+c.x*l,b.y+c.y*l]
 })
}
function path(points){
 return 'path("M'+points.map((a,i)=>(i?'L':'')+a[0].toFixed(1)+' '+a[1].toFixed(1)+'Q'+a.slice(2).map(v=>v.toFixed(1)).join(' ')).join('')+'Z")'
}

// The cut only defines a piece's own silhouette. No canvas or rectangle
// limits how far a plane can travel. All four right pieces share a print.
const cuts=[
 [[0,.026],[.49,0],[.563,.615],[.46,1],[.018,.98]],
 [[.49,0],[.684,.035],[.753,.504],[.563,.615]],
 [[.684,.035],[.98,0],[.966,.299],[.753,.504]],
 [[.563,.615],[.753,.504],[.926,.95],[.46,1]],
 [[.753,.504],[.966,.299],[1,.989],[.926,.95]]
];
const portraitCuts=[
 [[0,0],[.984,.01],[1,.582],[.325,.646],[.018,.604]],
 [[.018,.604],[.325,.646],[.503,.797],[0,.943]],
 [[.325,.646],[1,.582],[.503,.797]],
 [[0,.943],[.503,.797],[.695,.98],[.01,1]],
 [[.503,.797],[1,.582],[.98,1],[.695,.98]]
];
const flight=[
 [-1,-.13,-13,28,12],[.36,-.9,22,-36,28],[.98,-.38,29,25,-24],
 [-.22,.84,-21,31,-12],[.96,.28,-33,-32,37]
];
export function mountGlass(glass){
 const slab=$('#slab'),container=$('.pieces',glass);
 let previousTop,previousEntry;
 let width,height,portrait=false,words=[],amount=0,start=0,from=0,goal=0,ready=false,near=-1;
 const parts=flight.map((_,i)=>{
  const plane=document.createElement('div');plane.className='facet';
  const face=document.createElement('div');face.className='face';
  const id='glint-'+i;
  // Open SVG viewport, gently bevelled lower edge and a fine, lit rim.
  plane.innerHTML='<svg class="rim" aria-hidden="true"><defs><linearGradient id="'+id+'" x2=".28" y2="1"><stop stop-color="#fff3cd" stop-opacity=".85"/><stop offset=".27" stop-color="#f6bf66" stop-opacity=".28"/><stop offset=".64" stop-color="#86572c" stop-opacity=".42"/><stop offset="1" stop-color="#ffeac1" stop-opacity=".75"/></linearGradient></defs><path transform="translate(0 2)" stroke="#ae732e" stroke-opacity=".3" stroke-width="2.8"/><path stroke="url(#'+id+')" stroke-width="1.15"/></svg>';
  if(i)face.append(document.createElement('i'));
  plane.prepend(face);container.append(plane);
  plane.style.setProperty('--beam',(123+i*28)+'deg');
  face.onpointerenter=e=>{if(e.pointerType==='mouse')near=i};
  face.onpointerleave=()=>{if(near===i)near=-1};
  return {plane,face,paths:$$('path',plane),lift:0,v:0,cx:0,cy:0};
 });
 function split(){
  words=[];
  for(const el of $$('.print p>span,.print h2>span',slab)){
   const content=el.dataset[document.documentElement.lang];
   el.replaceChildren();
   content.split(' ').forEach((word,i)=>{
    const span=document.createElement('span');span.textContent=word;
    if(i)el.append(' ');el.append(span);words.push(span)
   })
  }
 }
 function layout(){
  width=glass.clientWidth;height=glass.clientHeight;
  portrait=matchMedia('(max-width:760px)').matches;
  const design=portrait?portraitCuts:cuts;
  const pad=clamp(width*.004,2.4,6);
  parts.forEach(({plane,face,paths},i)=>{
   const vertices=design[i].map(([x,y])=>({x:x*width,y:y*height}));
   const x0=Math.floor(Math.min(...vertices.map(v=>v.x)));
   const y0=Math.floor(Math.min(...vertices.map(v=>v.y)));
   const w=Math.ceil(Math.max(...vertices.map(v=>v.x)))-x0;
   const h=Math.ceil(Math.max(...vertices.map(v=>v.y)))-y0;
   const points=round(inset(vertices.map(({x,y})=>({x:x-x0,y:y-y0})),pad),portrait?14:24);
   const cssPath=path(points);
   face.style.clipPath=cssPath;
   for(const p of paths)p.setAttribute('d',cssPath.slice(6,-2));
   Object.assign(plane.style,{left:x0+'px',top:y0+'px',width:w+'px',height:h+'px'});
   if(i){
    const l=portrait?0:width*.438,y=portrait?.565*height:0;
    Object.assign(face.firstChild.style,{left:(l-x0)+'px',top:(y-y0)+'px',width:(width-l)+'px',height:(height-y)+'px'})
   }
   Object.assign(parts[i],{x0,y0,cx:x0+w*.5,cy:y0+h*.5});
  });
  slab.style.transformOrigin=parts[0].cx+'px '+parts[0].cy+'px';
  if(!ready||reduced.matches)paint(0,performance.now()/1000);
  ready=true
 }
 function paint(dt,now){
  const box=glass.getBoundingClientRect(),vh=innerHeight;
  const off=reduced.matches;
  const entry=off?1:clamp((vh*.99-box.top)/(vh*.795));
  const exit=off?1:clamp((box.bottom-vh*.025)/(vh*.38));
  const px=(pointer.x+1)*innerWidth/2-box.left,py=(pointer.y+1)*vh/2-box.top;
  const over=px>0&&px<width&&py>0&&py<height?pointer.power:0;
  const lastAmount=amount;
  let f=clamp((now-start)/(goal?.74:.82));
  if(off)amount=goal;
  else amount=from+(goal-from)*(goal?f*f*f:1-(1-f)**3);
  // Let stationary touch devices rest once the last piece has settled.
  if(portrait&&!off&&dt&&!over&&amount===lastAmount&&amount===goal&&previousTop===box.top&&previousEntry===entry)return;
  previousTop=box.top;previousEntry=entry;
  const tiltX=off?0:(.5-py/height)*over*4;
  const tiltY=off?0:(px/width-.5)*over*5;
  parts.forEach((part,i)=>{
   const {plane,cx,cy}=part,[fx,fy,rz,ry,rx]=flight[i];
   // No completion flag. Both directions sample the same scroll function.
   const assembled=smooth(.04*i,.86+.032*i,entry)*smooth(0,.94,exit);
   const s=clamp(1-assembled+amount);
   const hit=i>0&&!off&&over&&!goal&&near===i&&assembled>.94;
   plane.classList.toggle('away',s>.45);
   if(!i)slab.classList.toggle('away',s>.45);
   for(let j=0;j<3;j++){
    part.v+=((Number(hit)-part.lift)*170-part.v*19)*dt/3;
    part.lift+=part.v*dt/3
   }
   const hover=off?0:part.lift,drift=off||!i||portrait?0:Math.sin(now*(.54+i*.034)+i*2.35);
   const x=fx*innerWidth*s*(portrait?1.38:.97);
   const y=fy*vh*s+amount*vh*.55+drift*(i?3.5:1);
   const z=s*(190+i*41)+hover*(i?48:18);
   const turnX=tiltX+rx*s+(py-cy)*hover*.023;
   const turnY=tiltY+ry*s+(cx-px)*hover*.023;
   const style='translate3d('+x+'px,'+y+'px,'+z+'px) rotateZ('+(rz*(s+.8*amount)+drift*.22)+'deg) rotateY('+turnY+'deg) rotateX('+turnX+'deg)';
   const opacity=1-smooth(.22,.91,s),blur=s<.003?'none':'blur('+(s*12)+'px)';
   plane.style.transform=style;plane.style.opacity=opacity;plane.style.filter=blur;
   if(over){plane.style.setProperty('--gx',(px-part.x0)+'px');plane.style.setProperty('--gy',(py-part.y0)+'px')}
   plane.style.setProperty('--light',off?0:over*.19+.16*hover);
   plane.style.zIndex=hit?2:1;
   if(!i){
    // Keep the text, links and touch targets still while the glass catches the pointer.
    slab.style.transform=s>0?style:'none';
    slab.style.opacity=opacity;slab.style.filter=blur;
   }
  });
  const read=off?1:smooth(.29,.963,entry);
  for(const [i,el] of words.entries()){
   const p=smooth(0,1,(read*(words.length+4)-i)/5);
   if(p!==el._ink){el.style.opacity=.22+.78*p;el._ink=p}
  }
 }
 glass.addEventListener('readchange',()=>{
   from=amount;goal=+glass.classList.contains('reading');start=performance.now()/1000;
   near=-1;if(reduced.matches)paint(0,start)
 });
 document.addEventListener('language',()=>{split();paint(0,performance.now()/1000)});
 reduced.addEventListener('change',()=>paint(0,performance.now()/1000));
 slab.addEventListener('pointerover',e=>{if(e.pointerType==='mouse')near=0});
 slab.addEventListener('pointerleave',()=>{if(near===0)near=-1});
 split();layout();new ResizeObserver(layout).observe(glass);loop(glass,paint)
}
