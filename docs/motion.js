import Lenis from './assets/vendor/lenis.js';
import {$,$$,clamp,smooth,loop,reduced,inView} from './ui.js';

if(window.gsap && window.ScrollTrigger)window.gsap.registerPlugin(window.ScrollTrigger);

let engine;
function configure(){
 engine?.destroy();engine=null;
 if(reduced.matches)return;
 try{
  engine=new Lenis({
   lerp:.085,smoothWheel:true,autoRaf:false,syncTouch:false,
   prevent:node=>node.matches?.('dialog,.panel,.paper article,.ribbon'),
   virtualScroll:({event})=>!event.defaultPrevented&&
     !document.body.matches('.case-open,.menu-open')&&!$('dialog[open]')
  });
  // Align both sides of each pin in the same frame as the wheel update.
  engine.on('scroll',()=>window.ScrollTrigger?.update());
 }catch(err){console.warn('Using native scrolling',err)}
}
configure();reduced.addEventListener('change',configure);
export function travelTo(target,immediate=false){
 let y=target;
 if(target instanceof Element)y=target.getBoundingClientRect().top+scrollY-(parseFloat(getComputedStyle(target).scrollMarginTop)||0);
 y=clamp(y,0,Math.max(0,document.documentElement.scrollHeight-innerHeight));
 if(!engine){scrollTo({top:y,behavior:'instant'});return}
 // The expandable archive changes document height before ResizeObserver fires.
 if(immediate||target instanceof Element)engine.resize();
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
 el.style.opacity=smooth(0,.35,amount);
 el.style.filter=amount>=.999?'none':'blur('+((1-amount)*17)+'px)';
 el.style.transform='translate3d(0,'+((1-amount)*34)+'px,0)'
}
export function bindVeil(gate,{enter=true,exit=true}={}){
 watch(gate,({top,height},vh)=>{
  const p=(enter?smooth(0,.84,(vh-top)/vh):1)*(exit?smooth(0,.56,(height+top)/vh):1);
  gate.style.setProperty('--arrive',p);
  gate.style.setProperty('--veil',p>.998?'none':'blur('+((1-p)*18)+'px)');
  gate.style.setProperty('--scale',.89+p*.11)
 });
}
// A shared viewport as the last print yields to the camera. Keep the two
// measured sections in the normal flow, and move only the layers inside.
export const passage={position:0,assembly:0};
export function joinScenes(section,stage,onChange){
 const gallery=$('#gallery'),pin=$('.pin',gallery);
 gallery.classList.add('joined');
 function update({progress,start,end}){
  passage.position=progress;
  const h=end-start,shift=h*(1-progress);
  const leaving=progress>.025;
  if(pin.inert!==leaving)pin.inert=leaving;
  gallery.classList.toggle('leaving',leaving);
  gallery.classList.toggle('departed',progress>=1);
  stage.style.setProperty('--lift',-shift+'px');
  stage.style.setProperty('--studio',smooth(.04,.41,progress));
  stage.style.setProperty('--parts',smooth(.12,.38,progress));
  onChange(progress);
 }
 const trigger=window.ScrollTrigger.create({
  trigger:section,start:()=> 'top '+pin.offsetHeight+'px',end:'top top',
  onUpdate:update,onRefresh:update
 });
 return ()=>{
  trigger.kill();
  passage.position=passage.assembly=0;
  pin.inert=false;
  gallery.classList.remove('leaving','departed');
  gallery.classList.remove('joined');
  for(const name of ['--lift','--studio','--parts'])stage.style.removeProperty(name);
 }
}
// A quarter turn or a live motion preference change can add or remove
// several screens above the reader. Retain the section and its local progress.
function keepReadingPosition(){
 const sections=$$('main>section,footer');
 let width,height,y,layout,restoring=false;
 function snapshot(){
  width=innerWidth;height=innerHeight;y=scrollY;
  layout=sections.map(el=>{
   const rect=el.getBoundingClientRect();
   return {el,top:y+rect.top,span:Math.max(0,rect.height-height)};
  });
 }
 function reflow(){
  if(restoring)return;
  restoring=true;
  const {el,top,span}=layout.findLast(item=>item.top<=y+1)||layout[0];
  const distance=y-top;
  const inside=distance<=span+1;
  let progress=span>1?clamp(distance/span):0;
  if(inside&&el.id==='camera'&&!span){
   progress=Number($('.camera-stage',el).dataset.progress)||0;
  }
  requestAnimationFrame(()=>{
   window.ScrollTrigger?.refresh();
   const rect=el.getBoundingClientRect(),length=Math.max(0,rect.height-innerHeight);
   const shift=inside?length*progress:length+(distance-span)*innerHeight/height;
   travelTo(scrollY+rect.top+shift,true);
   window.ScrollTrigger?.update();
   // Discard any inertia caused by the layout change itself.
   window.ScrollTrigger?.getAll().forEach(scene=>scene.getTween()?.progress(1));
   restoring=false;
   snapshot();
   document.dispatchEvent(new Event('layoutrestored'));
  });
 }
 snapshot();
 addEventListener('scroll',()=>{
  if(!restoring&&width===innerWidth&&height===innerHeight)y=scrollY;
 },{passive:true});
 addEventListener('resize',()=>{
  if(width!==innerWidth||Math.abs(height-innerHeight)>height*.28)reflow();
  else if(!restoring)snapshot();
 });
 reduced.addEventListener('change',reflow,true);
 new ResizeObserver(()=>{
  if(!restoring&&width===innerWidth&&height===innerHeight)snapshot();
 }).observe(document.body);
}
export function mountReveals(){
 $$('.photo').forEach((a,i)=>{
  if(a.closest('.series-ready'))return;
  const photo=$('.crop',a),image=$('img',a),story=a.closest('.story'),label=$('.label',a);
  const fromLeft=story?i%3===0:i%2===0;
  const archivePhoto=!!a.closest('#archive-grid');
  let revealed=0;
  function draw(p,parallax){
   const v=(1-p)*180;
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
 $$('.chapter,.qa,.story h3,.section-title,.foot-grid>div').forEach((el,i)=>{
  if(el.closest('.series-ready,.folio'))return;
  watch(el,({top},vh)=>{
   const rest=scrollY+vh>=document.documentElement.scrollHeight-4;
   const p=rest?1:smooth(0,el.matches('.qa')?.14:.23,(vh-top+(el._offset||0))/vh-(el.closest('.foot-grid')?i%4*.019:0));
   el.style.setProperty('--draw',p);
   el._offset=(1-p)*34;wipe(el,p)
  })
 });
 bindVeil($('#gallery'),{exit:false});
 keepReadingPosition();
 addEventListener('resize',markDirty);
 document.addEventListener('language',markDirty);
 document.addEventListener('archivechange',markDirty);

 // Later scroll scenes move when the archive or an FAQ opens above them.
 let height,refresh;
 new ResizeObserver(([entry])=>{
  markDirty();
  const next=Math.round(entry.contentRect.height);
  if(next===height)return;
  height=next;
  clearTimeout(refresh);
  refresh=setTimeout(()=>window.ScrollTrigger?.refresh(),120);
 }).observe(document.body);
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

// Preserve spaces, line wrapping and a single accessible name while animating
// the letters. Text nodes are replaced by the locale switch before rebuilding.
export function mountType(){
 const nodes=$$('.section-title [data-ru],#join-title [data-ru],.hero-copy p [data-ru],.chapter h3[data-ru],.chapter h3 [data-ru]');
 const active=new Map();
 function stop(node){
  for(const animation of active.get(node)||[])animation.cancel();
  active.delete(node);
 }
 function play(node){
  stop(node);
  if(reduced.matches)return;
  const text=node.textContent;
  node.setAttribute('aria-label',text);
  const frag=document.createDocumentFragment(),chars=[];
  for(const word of text.split(/(\s+)/)){
   if(!word.trim()){frag.append(word);continue}
   const group=document.createElement('bdi');
   group.className='type-word';
   group.setAttribute('aria-hidden','true');
   for(const letter of word){
    const glyph=document.createElement('bdi');
    glyph.textContent=letter;
    group.append(glyph);chars.push(glyph);
   }
   frag.append(group);
  }
  node.replaceChildren(frag);
  const beat=Math.min(88,1260/Math.max(1,chars.length));
  active.set(node,chars.map((glyph,i)=>glyph.animate([
   {transform:'translateY(-.74em)',filter:'blur(13px)',opacity:0},
   {offset:.29,opacity:1,filter:'blur(6px)'},
   {transform:'none',filter:'blur(0)',opacity:1}
  ],{duration:790,delay:i*beat,easing:'cubic-bezier(.2,.65,.25,1)',fill:'backwards'})));
 }
 const observer=new IntersectionObserver(entries=>{
  for(const entry of entries){
   if(entry.isIntersecting)play(entry.target);
   else stop(entry.target);
  }
 },{rootMargin:'0px 0px -7% 0px',threshold:.08});
 function observe(){
  observer.disconnect();
  for(const node of nodes){
   stop(node);
   node.removeAttribute('aria-label');
   if(node.querySelector('.type-word'))node.textContent=node.textContent;
   if(!reduced.matches)observer.observe(node);
  }
 }
 document.addEventListener('language',observe);
 reduced.addEventListener('change',observe);
 if(document.documentElement.classList.contains('starting'))document.addEventListener('site-ready',observe,{once:true});
 else observe();
}
