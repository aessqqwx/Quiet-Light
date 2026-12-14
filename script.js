import {$,$$,root,save,t,reduced,focus,trap,file,shots,selection,lockScroll} from './ui.js';
import {mountReveals,mountType,travelTo,stopTravel} from './motion.js';
import {mountSeries} from './series.js';
import {mountArchiveMotion} from './archive-motion.js';
import {mountCamera} from './camera.js';
import {mountIsland} from './island.js';
import {openWhenReady} from './opening.js';

const header=$('.bar'),pop=$('#contacts'),menu=$('#mobile-nav'),burger=$('.burger'),contact=$('.contact-toggle');
function toggleMenu(on,restore=false){
 if(on){stopTravel();toggleContact(false)}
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
 document.title='Quiet Light — '+t('фотодневник','A shared photo journal');
 document.dispatchEvent(new Event('language'))
}
$$('.lang').forEach(el=>el.onclick=()=>{root.lang=t('en','ru');save('lang',root.lang);language()});
$$('.theme').forEach(el=>el.onclick=()=>{
 root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';save('theme',root.dataset.theme);
 document.dispatchEvent(new Event('theme'));trackHeader()
});
const sectionLinks=$$('.menu a,#mobile-nav a'),footer=$('#footer'),camera=$('#camera');
let lastColor;
function trackHeader(){
 const threshold=header.offsetHeight*.6,bounds=camera.getBoundingClientRect();
 const onCamera=bounds.top<=(reduced.matches?threshold:innerHeight*.75)&&bounds.bottom>threshold&&$('#featured').getBoundingClientRect().top>threshold;
 const past=!onCamera&&$('#gallery').getBoundingClientRect().top<=threshold;
 header.classList.toggle('past',past);
 document.body.classList.toggle('camera-active',onCamera);
 header.classList.toggle('at-end',footer.getBoundingClientRect().top<innerHeight*.84);
 const about=$('#about').getBoundingClientRect();
 if((about.bottom<0||about.top>innerHeight)&&$('#glass').classList.contains('reading'))write(false,false);
 const color=past&&root.dataset.theme==='light'?'#f8f3ec':'#070605';
 if(color!==lastColor){$('meta[name="theme-color"]').content=color;lastColor=color}
 for(const a of sectionLinks){
   const b=$(a.hash).getBoundingClientRect();
   if(b.top<innerHeight*.32&&b.bottom>innerHeight*.32)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')
 }
}
addEventListener('scroll',trackHeader,{passive:true});addEventListener('resize',trackHeader);
const archive=$('#archive-details'),toggle=$('#archive-toggle'),more=$('#archive-more'),collapse=$('#archive-collapse');
const initialArchiveCount=8,archiveBatch=12;
let archiveCount=initialArchiveCount,group=shots,archiveFilter='all';
function setHidden(el,hidden){if(el.hidden!==hidden)el.hidden=hidden}
function archiveText(){
 const count=Math.min(group.length,archiveCount),remaining=group.length-count;
 toggle.setAttribute('aria-expanded',!archive.hidden);
 $('span',toggle).textContent=archive.hidden?t('Открыть архив','Open archive'):t('Закрыть архив','Close archive');
 const progress=$('#archive-progress'),summary=count+' / '+group.length;
 if(progress.textContent!==summary)progress.textContent=summary;
 setHidden(more,remaining===0);setHidden(collapse,count<=initialArchiveCount);
 const amount=$('span:last-child',more),next='+'+Math.min(archiveBatch,remaining);
 if(amount.textContent!==next)amount.textContent=next;
}
function updateGrid(){
 const visible=new Set(group.slice(0,archiveCount).map(p=>p.a));
 // Keep existing cards in place. Only membership changes affect layout/observers.
 for(const {a} of shots)setHidden(a,!visible.has(a));
 archiveText();
 document.dispatchEvent(new Event('archivechange'));
}
function showArchive(on){
 setHidden(archive,!on);archiveText();
 document.dispatchEvent(new Event('archivechange'));
}
toggle.onclick=()=>showArchive(archive.hidden);
more.onclick=()=>{
 const first=group[archiveCount];
 if(!first)return;
 archiveCount=Math.min(group.length,archiveCount+archiveBatch);
 updateGrid();focus(first.a);
};
collapse.onclick=()=>{
 archiveCount=Math.min(initialArchiveCount,group.length);updateGrid();
 // Read the new document geometry after the hidden cards leave the layout.
 requestAnimationFrame(()=>{if(!archive.hidden){travelTo($('#archive'));focus(toggle)}});
};
$$('[data-archive-filter]').forEach(el=>el.onclick=()=>{
 const key=el.dataset.archiveFilter;
 if(key===archiveFilter)return;
 archiveFilter=key;
 $$('[data-archive-filter]').forEach(b=>{const pressed=String(b===el);if(b.getAttribute('aria-pressed')!==pressed)b.setAttribute('aria-pressed',pressed)});
 group=shots.filter(p=>key==='all'||p.topic===key);
 archiveCount=Math.min(initialArchiveCount,group.length);
 updateGrid();
});
function route(hash,instant=false){
 const target=document.getElementById(hash==='#selected-title'?'gallery':hash==='#archive-grid'?'archive':hash.slice(1));if(!target)return;
 if(hash.startsWith('#archive'))showArchive(hash!=='#archive');
 if(hash==='#about'&&$('#glass').classList.contains('reading'))write(false,false);
 closePanels();
 document.dispatchEvent(new Event('navigate'));
 travelTo(target,instant);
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
 notify(t('Скопировано','Copied'))
}
$('.handle').onclick=e=>copy(e.currentTarget,e.currentTarget.dataset.copy);
$('#support').onclick=()=>$('#donate-dialog').showModal();
const viewer=$('#lightbox'),output=$('#lightbox-image');
for(const dlg of $$('dialog')){
 dlg.onclick=e=>{if(e.target===dlg||e.target.closest('.close,[data-close]')){if(dlg===viewer)closeViewer();else dlg.close()}};
 dlg.onkeydown=e=>trap(e,dlg);
}
let pool=[],position,loadToken=0,afterView,printTransition,sourceFor,closing=false;
function printFrom(card,shot,reverse=false){
 if(!card)return;
 // Re-measure on the way back. The viewer can change photos, and the phone
 // may have turned while it was open. Account for the tilted side prints.
 const source=card.getBoundingClientRect();
 if(!source.width||source.bottom<0||source.top>innerHeight)return;
 const photo=card.closest('.photo');
 const angle=photo?parseFloat(getComputedStyle(photo).rotate)||0:0;
 const radians=angle*Math.PI/180;
 const zoom=source.width/(card.offsetWidth*Math.cos(radians)+card.offsetHeight*Math.abs(Math.sin(radians)));
 const sw=card.offsetWidth*zoom,sh=card.offsetHeight*zoom;
 const target=output.getBoundingClientRect(),width=Math.min(target.width,target.height*shot.w/shot.h);
 const height=width*shot.h/shot.w;
 if(!sw||!sh||!width||!height)return;
 // Match the source crop to the same image in the viewer, then reveal its edges.
 const scale=Math.max(sw/width,sh/height),style=getComputedStyle($('img',card));
 const [x,y]=style.objectPosition.split(' ').map(value=>parseFloat(value)/100);
 const shiftX=(width*scale-sw)*(.5-(Number.isFinite(x)?x:.5));
 const shiftY=(height*scale-sh)*(.5-(Number.isFinite(y)?y:.5));
 const dx=source.left+source.width/2-target.left-target.width/2+shiftX;
 const dy=source.top+source.height/2-target.top-target.height/2+shiftY;
 const insetX=(target.width-sw/scale)/2,insetY=(target.height-sh/scale)/2;
 const radius=(parseFloat(getComputedStyle(card).borderRadius)||0)/scale;
 const keyframes=[
  {transform:`translate(${dx}px,${dy}px) rotate(${angle}deg) scale(${scale})`,
   clipPath:`inset(${insetY-shiftY/scale}px ${insetX+shiftX/scale}px ${insetY+shiftY/scale}px ${insetX-shiftX/scale}px round ${radius}px)`},
  {transform:'none',clipPath:'inset(0px round 0px)'}
 ];
 return output.animate(reverse?keyframes.reverse():keyframes,{
  duration:reverse?450:580,easing:'cubic-bezier(.52,.01,.17,1)',fill:'both'
 });
}
function showPhoto(i,source){
 if(closing)return;
 printTransition?.cancel();
 position=(i+pool.length)%pool.length;
 const shot=pool[position],token=++loadToken,src=file(shot.id),preview=source&&$('img',source).currentSrc||file(shot.id,'sm');
 $('#lightbox-title').textContent=shot.title;$('#lightbox-count').textContent=(position+1)+' / '+pool.length;
 output.alt=shot.alt;output.src=preview;$('#lightbox-status').textContent='';
 const image=new Image();image.src=src;
 image.decode().then(()=>{if(token===loadToken)output.src=src}).catch(()=>{if(token===loadToken)$('#lightbox-status').textContent=t('Доступно только превью','Preview only')});
 if(!reduced.matches)printTransition=(source&&printFrom(source,shot))||output.animate(
  [{opacity:.3,transform:'scale(.98)'},{opacity:1,transform:'none'}],{duration:320,easing:'ease-out'});
}
function lightbox(items,i,onClose,locate){
 stopTravel();
 afterView=onClose;pool=items;sourceFor=locate;closing=false;
 const source=!reduced.matches&&sourceFor?.(i);
 viewer.classList.toggle('print-opening',!!source);
 viewer.showModal();showPhoto(i,source);focus($('.close',viewer));
}
function closeViewer(){
 if(closing||!viewer.open)return;
 if(!sourceFor||reduced.matches){viewer.close();return}
 closing=true;
 const dest=sourceFor(position);
 printTransition?.cancel();
 viewer.classList.add('returning');
 printTransition=printFrom(dest,pool[position],true)||output.animate(
  [{opacity:1,transform:'none'},{opacity:0,transform:'scale(.88)'}],{duration:320,fill:'both'});
 printTransition.finished.then(()=>viewer.close(),()=>{if(closing)viewer.close()});
}
viewer.addEventListener('cancel',e=>{e.preventDefault();closeViewer()});
viewer.addEventListener('close',()=>{
 closing=false;sourceFor=null;viewer.classList.remove('returning');
 ++loadToken;printTransition?.cancel();output.removeAttribute('src');afterView?.(position);afterView=null;
});
reduced.addEventListener('change',()=>{if(reduced.matches)printTransition?.cancel()});
$('.prev',viewer).onclick=()=>showPhoto(position-1);$('.next',viewer).onclick=()=>showPhoto(position+1);
viewer.addEventListener('keydown',e=>{if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();showPhoto(position+(e.key==='ArrowRight'?1:-1))}});
let gesture;
viewer.addEventListener('touchstart',e=>{gesture=e.touches.length===1?e.touches[0]:null},{passive:true});
viewer.addEventListener('touchend',e=>{if(!gesture)return;const dx=e.changedTouches[0].clientX-gesture.clientX,dy=e.changedTouches[0].clientY-gesture.clientY;gesture=null;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5)showPhoto(position-Math.sign(dx))},{passive:true});
$$('.photo').forEach(el=>el.onclick=e=>{
 if(e.ctrlKey||e.metaKey)return;
 e.preventDefault();const story=el.closest('.story');
 const items=story?$$('.photo',story).map(a=>shots.find(p=>p.id===a.dataset.photo)):group;
 const links=story?$$('.photo',story):items.map(p=>p.a);
 const locate=i=>$('.crop',links[i]);
 lightbox(items,items.findIndex(p=>p.id===el.dataset.photo),null,locate);
});
$$('[data-doc]').forEach(button=>button.onclick=()=>{
 const modal=document.getElementById(button.dataset.doc);modal.showModal();modal.scrollTop=0
});
$$('.qa button').forEach(button=>button.onclick=()=>{
 const expanded=button.getAttribute('aria-expanded')==='true';
 button.setAttribute('aria-expanded',!expanded);
 document.getElementById(button.getAttribute('aria-controls')).inert=expanded
});
mountSeries();
// Mount from top to bottom. ScrollTrigger must measure the camera's
// pinned distance before calculating the archive and island positions.
const cameraReady=mountCamera();
mountArchiveMotion(lightbox);
document.addEventListener('language',archiveText);updateGrid();showArchive(location.hash.startsWith('#archive-'));
mountIsland();
mountReveals();
language();trackHeader();mountType();
addEventListener('load',()=>{if(location.hash&&scrollY<2)route(location.hash,true)},{once:true});
for(const name of ['wheel','touchmove'])document.addEventListener(name,lockScroll,{passive:false});
const galleryReady=import('./carousel.js').then(m=>m.mount(lightbox,closePanels));
openWhenReady({cameraReady,galleryReady});
const glass=$('#glass'),read=$('#read'),back=$('#backglass');
function write(on,restore=true){
 if(on)travelTo($('#about'));
 glass.classList.toggle('reading',on);$('.paper').inert=!on;$('#slab').inert=on;
 glass.dispatchEvent(new Event('readchange'));
 if(on)$('.paper article').scrollTop=0;
 if(restore)focus(on?back:read);
}
read.onclick=()=>write(true);back.onclick=()=>write(false);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&glass.classList.contains('reading'))write(false)});
import {mountGlass} from './glass.js';
mountGlass(glass);
