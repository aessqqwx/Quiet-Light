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
Object.defineProperty(reduced,'matches',{get:()=>lite()||slow.matches});
export const motion=()=>reduced.matches?'instant':'smooth';
export const shots=$$('#archive-grid .photo').map(a=>{
 const {w,h,photo:id,topic}=a.dataset, name=$('[data-ru]',a).dataset,alt=$('img',a).dataset;
 return {id,a,topic,w:+w,h:+h,get title(){return t(name.ru,name.en)}, get alt(){return t(alt.altRu,alt.altEn)}};
});
export const selection=['spiral','fern','archive-13','milky-way','golden-hour','lantern','archive-01','dusk','night-drive','birds','blue-motion','perspective','drift','archive-34'].map(id=>shots.find(p=>p.id===id));
export const categories={city:['Город','City'],nature:['Природа','Nature'],motion:['Движение','Motion'],details:['Детали','Details']};
export const category=p=>t(...(special[p.id]||categories[p.topic]));
const special={spiral:['Архитектура','Architecture'],'milky-way':['Ночное небо','Night sky'],lantern:['Свет','Light'],perspective:['Архитектура','Architecture']};
export const colors=['#c8dcec','#8bca9a','#d2a780','#9de1d6','#f3ac5c','#ffc563','#679fff','#b7a294','#b8baea','#e2dfdf','#3cbdfe','#caab9c','#ef535b','#ffc695'];
export const focus=el=>el?.focus({preventScroll:true});
export function trap(e,parent){
 if(e.key!=='Tab')return;
 const items=$$('button,a[href],[tabindex="0"]',parent).filter(a=>a.offsetWidth&&!a.closest('[inert]'));
 const i=items.indexOf(document.activeElement);
 if(i===-1||i===(e.shiftKey?0:items.length-1)){e.preventDefault();focus(items[e.shiftKey?items.length-1:0])}
}
export function lockScroll(e){
 if(e.ctrlKey||e.touches?.length>1||e.target.closest('.panel,#index>div'))return;
 if(document.body.classList.contains('case-open')||document.body.classList.contains('listing'))e.preventDefault();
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
export function loop(el,paint,enabled=()=>true){
 let prev=0,frame=0,visible=false;
 function tick(now){
   frame=0;if(!visible||document.hidden||reduced.matches||!enabled()){prev=0;return}
   const dt=prev?Math.min(.05,(now-prev)/1000):1/60;prev=now;
   paint(dt,now/1000);frame=requestAnimationFrame(tick);
 }
 function sync(){if(!frame)frame=requestAnimationFrame(tick)}
 inView(el,v=>{visible=v;sync()});document.addEventListener('visibilitychange',sync);reduced.addEventListener('change',sync);
 return sync
}
