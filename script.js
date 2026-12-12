import {$,$$,root,save,t,reduced,motion,focus,trap,file,shots,selection,inView,lazy,lockScroll} from './ui.js';
import './opening.js';

const header=$('.bar'),pop=$('#contacts'),menu=$('#mobile-nav'),burger=$('.burger'),contact=$('.contact-toggle');
function toggleMenu(on,restore=false){
 if(on)toggleContact(false);
 document.body.classList.toggle('menu-open',on);burger.setAttribute('aria-expanded',on);menu.inert=!on;
 burger.setAttribute('aria-label',on?t('Закрыть меню','Close menu'):t('Открыть меню','Open menu'));
 if(on)focus($('a',menu));else if(restore)focus(burger);
}
function toggleContact(on,restore=false){
 if(on)toggleMenu(false);
 pop.inert=!on;contact.setAttribute('aria-expanded',on);if(restore)focus(contact)
}
function closePanels(){toggleMenu(false);toggleContact(false)}
burger.onclick=()=>toggleMenu(menu.inert);
contact.onclick=()=>toggleContact(pop.inert);
document.addEventListener('pointerdown',e=>{if(!pop.contains(e.target)&&!contact.contains(e.target))toggleContact(false)});
document.addEventListener('focusin',e=>{if(!pop.contains(e.target)&&!contact.contains(e.target))toggleContact(false)});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){if(!menu.inert)toggleMenu(false,true);if(!pop.inert)toggleContact(false,true)}
 if(!menu.inert)trap(e,menu)
});
matchMedia('(min-width:901px)').addEventListener('change',e=>{if(e.matches)toggleMenu(false)});
function language(){
 $$('[data-ru]').forEach(el=>el.textContent=el.dataset[root.lang]);
 $$('[data-aria-ru]').forEach(el=>el.setAttribute('aria-label',t(el.dataset.ariaRu,el.dataset.ariaEn)));
 $$('[data-alt-ru]').forEach(el=>el.alt=t(el.dataset.altRu,el.dataset.altEn));
 $$('.lang').forEach(el=>el.textContent=root.lang.toUpperCase());
 document.title='Quiet Light — '+t('визуальный дневник','A visual diary');
 document.dispatchEvent(new Event('language'))
}
$$('.lang').forEach(el=>el.onclick=()=>{root.lang=t('en','ru');save('lang',root.lang);language()});
$$('.theme').forEach(el=>el.onclick=()=>{
 root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';save('theme',root.dataset.theme);
 document.dispatchEvent(new Event('theme'));trackHeader()
});
const sectionLinks=$$('.menu a');
let lastColor;
function trackHeader(){
 const past=$('#gallery').getBoundingClientRect().top<=header.offsetHeight*.6;
 header.classList.toggle('past',past);
 const about=$('#about').getBoundingClientRect(),overGlass=about.top<header.offsetHeight*.6&&about.bottom>header.offsetHeight*.6;
 header.classList.toggle('over-glass',overGlass);
 const color=past&&!overGlass&&root.dataset.theme==='light'?'#f5f3f2':'#050507';
 if(color!==lastColor){$('meta[name="theme-color"]').content=color;lastColor=color}
 for(const a of sectionLinks){
   const b=$(a.hash).getBoundingClientRect();
   if(b.top<innerHeight*.32&&b.bottom>innerHeight*.32)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')
 }
}
addEventListener('scroll',trackHeader,{passive:true});addEventListener('resize',trackHeader);
const archive=$('#archive-details'),toggle=$('#archive-toggle'),more=$('#archive-more'),collapse=$('#archive-collapse');
let archiveCount=8,group=shots;
function archiveText(){
 toggle.setAttribute('aria-expanded',!archive.hidden);
 $('span',toggle).textContent=archive.hidden?t('Открыть архив','Open archive'):t('Закрыть архив','Close archive');
 $('#archive-progress').textContent=Math.min(group.length,archiveCount)+' / '+group.length;
 more.hidden=group.length<=archiveCount;collapse.hidden=archiveCount<=8;
 $('span:last-child',more).textContent='+'+Math.min(12,Math.max(0,group.length-archiveCount));
}
function updateGrid(){
 const visibles=group.slice(0,archiveCount);
 for(const {a} of shots){
   const show=visibles.some(p=>a===p.a);
   if(a.hidden&&show&&!reduced.matches)a.animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:480,delay:(visibles.findIndex(p=>p.a===a)%4)*45,fill:'backwards',easing:'cubic-bezier(.22,1,.36,1)'});
   a.hidden=!show
 }
 archiveText();
}
function showArchive(on){archive.hidden=!on;updateGrid()}
toggle.onclick=()=>showArchive(archive.hidden);
more.onclick=()=>{const first=group[archiveCount];archiveCount+=12;updateGrid();if(first)focus(first.a)};
collapse.onclick=()=>{archiveCount=8;updateGrid();$('#archive').scrollIntoView({behavior:motion()});focus(more)};
$$('[data-archive-filter]').forEach(el=>el.onclick=()=>{
 const key=el.dataset.archiveFilter;
 $$('[data-archive-filter]').forEach(b=>b.setAttribute('aria-pressed',b===el));
 group=shots.filter(p=>key==='all'||p.topic===key);archiveCount=8;updateGrid();
});
document.addEventListener('language',archiveText);showArchive(location.hash.startsWith('#archive'));
function route(hash,instant=false){
 const target=document.getElementById(hash.slice(1));if(!target)return;
 if(hash.startsWith('#archive'))showArchive(true);
 closePanels();
 document.dispatchEvent(new Event('navigate'));
 target.scrollIntoView({behavior:instant?'instant':motion(),block:'start'});
 if(target.tabIndex===-1&&!target.hasAttribute('tabindex'))target.setAttribute('tabindex','-1');
 focus(target)
}
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href^="#"]');
 if(!a||e.ctrlKey||e.metaKey||!a.hash)return;
 e.preventDefault();if(location.hash!==a.hash)history.pushState(null,'',a.hash);route(a.hash)
});
addEventListener('popstate',()=>route(location.hash||'#top',true));
let toastTimer;
function notify(msg){
 const el=$('#toast');el.textContent=msg;el.classList.add('show');
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2100)
}
async function copy(btn,str){
 try{await navigator.clipboard.writeText(str)}catch{
   const input=document.createElement('textarea');input.value=str;(btn.closest('dialog')||document.body).append(input);
   input.select();const ok=document.execCommand('copy');input.remove();focus(btn);if(!ok)return notify(str)
 }
 btn.classList.add('copied');setTimeout(()=>btn.classList.remove('copied'),1800);
 if(btn.id==='copy-card'){
  const label=$('span',btn);label.textContent=t('Скопировано','Copied');setTimeout(()=>label.textContent=label.dataset[root.lang],1800)
 }else notify(t('Скопировано','Copied'))
}
$('.handle').onclick=e=>copy(e.currentTarget,e.currentTarget.dataset.copy);
$('#copy-card').onclick=e=>copy(e.currentTarget,$('#card-number').textContent.replace(/\s/g,''));
$('#support').onclick=()=>$('#donate-dialog').showModal();
const viewer=$('#lightbox'),output=$('#lightbox-image');
for(const dlg of $$('dialog')){
 dlg.onclick=e=>{if(e.target===dlg||e.target.closest('.close,[data-close]'))dlg.close()};
 dlg.onkeydown=e=>trap(e,dlg);
}
let pool=[],position,loadToken=0,afterView;
function showPhoto(i){
 position=(i+pool.length)%pool.length;
 const shot=pool[position],token=++loadToken,src=file(shot.id),preview=file(shot.id,'sm');
 $('#lightbox-title').textContent=shot.title;$('#lightbox-count').textContent=(position+1)+' / '+pool.length;
 output.alt=shot.alt;output.src=preview;$('#lightbox-status').textContent='';
 const image=new Image();image.src=src;
 image.decode().then(()=>{if(token===loadToken)output.src=src}).catch(()=>{if(token===loadToken)$('#lightbox-status').textContent=t('Доступно только превью','Preview only')});
 if(!reduced.matches)output.animate([{opacity:.3,transform:'scale(.98)'},{opacity:1,transform:'none'}],{duration:320,easing:'ease-out'})
}
function lightbox(items,i,onClose){afterView=onClose;pool=items;showPhoto(i);viewer.showModal();focus($('.close',viewer))}
viewer.addEventListener('close',()=>{++loadToken;output.removeAttribute('src');afterView?.(position);afterView=null});
$('.prev',viewer).onclick=()=>showPhoto(position-1);$('.next',viewer).onclick=()=>showPhoto(position+1);
viewer.addEventListener('keydown',e=>{if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();showPhoto(position+(e.key==='ArrowRight'?1:-1))}});
let gesture;
viewer.addEventListener('touchstart',e=>{gesture=e.touches.length===1?e.touches[0]:null},{passive:true});
viewer.addEventListener('touchend',e=>{if(!gesture)return;const dx=e.changedTouches[0].clientX-gesture.clientX,dy=e.changedTouches[0].clientY-gesture.clientY;gesture=null;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5)showPhoto(position-Math.sign(dx))},{passive:true});
$$('.photo').forEach(el=>el.onclick=e=>{
 if(e.ctrlKey||e.metaKey)return;
 e.preventDefault();const story=el.closest('.story');
 const items=story?$$('.photo',story).map(a=>shots.find(p=>p.id===a.dataset.photo)):group;
 lightbox(items,items.findIndex(p=>p.id===el.dataset.photo));
});
for(const el of $$('[data-enter]')){
 const observer=inView(el,yes=>{if(!yes)return;observer.disconnect();
   if(reduced.matches)return;
   el.animate([{opacity:0,transform:'translateY(26px)'},{opacity:1,transform:'none'}],{duration:740,easing:'cubic-bezier(.22,1,.36,1)'});
   $$('.crop',el).forEach((m,i)=>m.animate([{clipPath:'inset(0 0 100% 0)'},{clipPath:'inset(0 0 0 0)'}],{duration:850,delay:70*i,fill:'backwards',easing:'cubic-bezier(.22,1,.36,1)'}))
 })
}
language();trackHeader();
addEventListener('load',()=>{if(location.hash&&scrollY<2)route(location.hash,true)},{once:true});
for(const name of ['wheel','touchmove'])document.addEventListener(name,lockScroll,{passive:false});
import('./carousel.js').then(m=>m.mount(lightbox,closePanels));
const glass=$('#glass'),read=$('#read'),back=$('#backglass');
function write(on){
 glass.classList.toggle('reading',on);$('.paper').inert=!on;$('#slab').inert=on;
 glass.dispatchEvent(new Event('readchange'));
 if(on)$('.paper article').scrollTop=0;
 focus(on?back:read);
}
read.onclick=()=>write(true);back.onclick=()=>write(false);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&glass.classList.contains('reading'))write(false)});
lazy(glass,async()=>{const {mountGlass}=await import('./glass.js');mountGlass(glass)});
