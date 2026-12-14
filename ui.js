export const $=(s,el=document)=>el.querySelector(s), $$=(s,el=document)=>[...el.querySelectorAll(s)];
export const root=document.documentElement;
export const read=key=>{try{return localStorage.getItem('quietlight-'+key)}catch{}};
export function save(key,value){try{localStorage.setItem('quietlight-'+key,value)}catch{}}
export const t=(ru,en)=>root.lang==='en'?en:ru;
export const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
export function smooth(a,b,n){const p=clamp((n-a)/(b-a));return p*p*(3-2*p)}
export const pad=n=>String(n).padStart(2,'0');
export const file=(id,small='')=>'assets/photos/'+id+(small?'-'+small:'')+'.webp';
export const slow=matchMedia('(prefers-reduced-motion: reduce)');
export const lite=()=>root.classList.contains('lite');
export const reduced=new EventTarget();
// Avoid polling MediaQueryList.matches on every animation frame. A synchronous
// read can consume a pending change before Chromium notifies the scene listeners.
let systemReduced=slow.matches;
slow.addEventListener('change',event=>{systemReduced=event.matches});
Object.defineProperty(reduced,'matches',{get:()=>lite()||systemReduced});
export const motion=()=>reduced.matches?'instant':'smooth';
export const shots=$$('#archive-grid .photo').map(a=>{
 const {w,h,photo:id,topic}=a.dataset, name=$('[data-ru]',a).dataset,alt=$('img',a).dataset;
 return {id,a,topic,w:+w,h:+h,get title(){return t(name.ru,name.en)}, get alt(){return t(alt.altRu,alt.altEn)}};
});
export const selection=['spiral','fern','archive-13','milky-way','golden-hour','lantern','archive-01','dusk','night-drive','birds','blue-motion','perspective','drift','archive-34'].map(id=>shots.find(p=>p.id===id));
export const categories={city:['Город','City'],nature:['Природа','Nature'],motion:['Движение','Motion'],details:['Детали','Details']};
export const category=p=>t(...(special[p.id]||categories[p.topic]));
const special={spiral:['Архитектура','Architecture'],'milky-way':['Ночное небо','Night sky'],lantern:['Свет','Light'],perspective:['Архитектура','Architecture']};
export const colors=['#ffd596','#e0aa63','#e19048','#f6cc90','#fcaa4a','#ffd480','#e9a261','#c79471','#f4be82','#fee1b2','#ffbc66','#dda263','#e78041','#ffc695'];
export const focus=el=>el?.focus({preventScroll:true});
export function trap(e,parent){
 if(e.key!=='Tab')return;
 const items=$$('button,a[href],[tabindex="0"]',parent).filter(a=>a.offsetWidth&&!a.closest('[inert]'));
 const i=items.indexOf(document.activeElement);
 if(i===-1||i===(e.shiftKey?0:items.length-1)){e.preventDefault();focus(items[e.shiftKey?items.length-1:0])}
}
export function lockScroll(e){
 if(e.ctrlKey||e.touches?.length>1||e.target.closest('.panel'))return;
 if(document.body.classList.contains('case-open'))e.preventDefault();
}
export function inView(el,callback,margin='0px'){
 const obs=new IntersectionObserver(([entry])=>callback(entry.isIntersecting),{rootMargin:margin});
 obs.observe(el);return obs;
}
export function lazy(el,fn,margin='35% 0px'){
 let near=false,started=false;
 const run=()=>{if(!near||reduced.matches||started)return;
   started=true;fn().catch(e=>{started=false;console.warn('Optional scene unavailable',e)})};
 inView(el,v=>{near=v;run()},margin);reduced.addEventListener('change',run);
}

// A single clock for inertial scrolling, the camera, glass and petals.
// Offscreen observers remove their callbacks from the frame altogether.
const frames=new Set();
let last=0,id;
function tick(now){
 id=0;
 if(document.hidden||reduced.matches){last=0;return}
 const dt=last?Math.min(.05,(now-last)/1000):1/60;
 last=now;
 for(const fn of frames)fn(dt,now/1000);
 wake()
}
function wake(){if(!id&&!document.hidden&&!reduced.matches&&frames.size)id=requestAnimationFrame(tick)}
document.addEventListener('visibilitychange',wake);
reduced.addEventListener('change',wake);
export function loop(el,paint,enabled=()=>true){
 let visible=!el;
 function sync(){
   if(visible&&enabled()){frames.add(paint);wake()}
   else frames.delete(paint)
 }
 if(el)inView(el,v=>{visible=v;sync()},'80px 0px');
 reduced.addEventListener('change',sync);sync();return sync
}

// Let the loading screen and the WebGL/CSS gallery share the actual decoded
// previews, including when a deep link brings the gallery onscreen at startup.
const previews=new WeakMap();
export function previewImage(photo){
 if(!previews.has(photo)){
  const image=new Image();
  image.decoding='async';image.draggable=false;
  image.src=file(photo.id,'sm');
  previews.set(photo,image);
 }
 const image=previews.get(photo);
 image.alt=photo.alt;
 return image;
}
