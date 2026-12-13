import Lenis from './assets/vendor/lenis.js';
import {$,$$,clamp,smooth,loop,reduced,inView} from './ui.js';

let engine;
function configure(){
 engine?.destroy();engine=null;
 if(reduced.matches)return;
 try{
  engine=new Lenis({
   lerp:.085,smoothWheel:true,autoRaf:false,syncTouch:false,
   prevent:node=>node.matches?.('dialog,.panel,#index,.paper article,.ribbon'),
   virtualScroll:({event})=>!event.defaultPrevented&&
     !document.body.matches('.case-open,.listing,.menu-open')&&!$('dialog[open]')
  })
 }catch(err){console.warn('Using native scrolling',err)}
}
configure();reduced.addEventListener('change',configure);
export function travelTo(target,immediate=false){
 let y=target;
 if(target instanceof Element)y=target.getBoundingClientRect().top+scrollY-(parseFloat(getComputedStyle(target).scrollMarginTop)||0);
 y=clamp(y,0,Math.max(0,document.documentElement.scrollHeight-innerHeight));
 if(!engine){scrollTo({top:y,behavior:'instant'});return}
 // The expandable archive changes document height before ResizeObserver fires.
 if(target instanceof Element)engine.resize();
 engine.scrollTo(y,{immediate,force:true,lerp:.085})
}
export function stopTravel(){if(engine?.isScrolling)engine.reset()}
export const moving=()=>engine?.isScrolling==='smooth';
for(const event of ['pointerdown','keydown','touchstart'])addEventListener(event,stopTravel,{passive:true,capture:true});
const cursor=$('#cursor-light'),aim={x:0,y:0,inside:false};
export const pointer={x:0,y:0,power:0};
addEventListener('pointermove',e=>{
 if(e.pointerType==='touch'||reduced.matches)return;
 aim.x=e.clientX/innerWidth*2-1;aim.y=e.clientY/innerHeight*2-1;
 aim.inside=true
},{passive:true});
function leave(){aim.x=aim.y=0;aim.inside=false}
document.documentElement.addEventListener('pointerleave',leave);
addEventListener('blur',leave);
loop(null,(dt,time)=>{
 engine?.raf(time*1000);
 const k=1-Math.pow(.92,dt*60);
 if(!aim.inside&&pointer.power<.001)return;
 pointer.x+=(aim.x-pointer.x)*k;pointer.y+=(aim.y-pointer.y)*k;
 pointer.power+=(Number(aim.inside)-pointer.power)*k;
 cursor.style.transform='translate3d('+((pointer.x+1)*innerWidth/2)+'px,'+((pointer.y+1)*innerHeight/2)+'px,0) translate(-50%,-50%)';
 cursor.style.opacity=pointer.power
});

// Rectangles are measured on stationary parents. Only their children move.
const visible=new Map();
let dirty=true,previous=-1;
function markDirty(){dirty=true}
const observer=new IntersectionObserver(entries=>{
 for(const {target:el,isIntersecting} of entries){
  if(isIntersecting)visible.set(el,el._reveal);
  else visible.delete(el)
 }
 dirty=true
},{rootMargin:'12% 0px'});
function watch(el,render){
 el._reveal=render;observer.observe(el)
}
function wipe(el,amount){
 el.style.opacity=amount;
 el.style.filter=amount>=.999?'none':'blur('+((1-amount)*8)+'px)';
 el.style.transform='translate3d(0,'+((1-amount)*34)+'px,0)'
}
export function mountReveals(){
 $$('.photo').forEach((a,i)=>{
  const photo=$('.crop',a),image=$('img',a),story=a.closest('.story'),label=$('.label',a);
  const fromLeft=story?i%3===0:i%2===0;
  const archivePhoto=!!a.closest('#archive-grid');
  let revealed=0;
  function draw(p,parallax){
   const v=(1-p)*100;
   const l=fromLeft?0:v,r=fromLeft?100:100-v;
   const a0=(1-p)*16;
   photo.style.clipPath=p===1?'none':'polygon('+l+'% '+a0+'%, '+r+'% 0%, '+(r-a0)+'% '+(100-v*.4)+'%, '+(l+a0)+'% 100%)';
   photo.style.opacity=Math.min(1,p*2);
   image.style.transform='translateY('+((.5-parallax)*6)+'%) scale('+(1.065+(1-p)*.08)+')';
   label.style.opacity=p;
  }
  // Prepare unseen archive cards once. Their reveal progress survives filtering,
  // pagination, closing/reopening the archive, and scrolling backwards.
  if(archivePhoto&&!reduced.matches)draw(0,.5);
  watch(a,({top,height},vh)=>{
   const stagger=innerWidth<620?(i%2)*.025:(story?i%3:i%4)*.03;
   const next=smooth(0,.29,(vh-top)/vh-stagger);
   const p=archivePhoto?(revealed=Math.max(revealed,next)):next;
   draw(p,clamp((vh-top)/(vh+height)));
  });
 });
 $$('.chapter,.qa,.story h3,.section-title,#join>div,.foot-grid>div').forEach((el,i)=>{
  watch(el,({top},vh)=>{
   const rest=scrollY+vh>=document.documentElement.scrollHeight-4;
   const p=rest?1:smooth(0,el.matches('.qa')?.14:.23,(vh-top+(el._offset||0))/vh-(el.closest('.foot-grid')?i%4*.019:0));
   el.style.setProperty('--draw',p);
   el._offset=(1-p)*34;wipe(el,p)
  })
 });
 const gate=$('#gallery');
 watch(gate,({top,height},vh)=>{
  const p=smooth(0,.84,(vh-top)/vh)*smooth(0,.56,(height+top)/vh);
  gate.style.setProperty('--arrive',p);
  gate.style.setProperty('--veil',p>.998?'none':'blur('+((1-p)*10)+'px)');
  gate.style.setProperty('--scale',.89+p*.11)
 });
 addEventListener('resize',markDirty);
 document.addEventListener('language',markDirty);
 document.addEventListener('archivechange',markDirty);
 new ResizeObserver(markDirty).observe(document.body);
 reduced.addEventListener('change',markDirty);
 loop(null,()=>{
  if(!dirty&&previous===scrollY)return;
  previous=scrollY;dirty=false;
  const vh=innerHeight;
  const batch=Array.from(visible,([el,render])=>[el.getBoundingClientRect(),render]);
  // An IO callback can lag behind a visibility change by one frame.
  // Never calculate progress from a hidden element's zero rectangle.
  for(const [bounds,render] of batch)if(bounds.width>0&&bounds.height>0)render(bounds,vh)
 });
}
