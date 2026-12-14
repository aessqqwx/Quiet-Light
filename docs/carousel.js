import {travelTo} from './motion.js';
import {$,$$,selection as photos,t,clamp,pad,root,file,reduced,category,colors,focus,trap,inView,lazy} from './ui.js';

export function mount(lightbox,dismissNav){
 const gallery=$('#gallery'),pin=$('.pin'),stage=$('.stage'),strip=$('.ribbon'),bar=$('.track i');
 const detail=$('#case'),panel=$('.panel');
 const follow=$('.follow'),max=photos.length-1,header=$('.bar');
 const state={target:0,opened:-1,over:-1,mouse:{x:0,y:0,inside:false},flat:true,visible:false,dragging:false};
 let scene,suppressClick=false,active=-1,pressed,restore,countFrame,frame;
 const tick=[],captions=[],cards=[];
 const clampIndex=n=>clamp(Math.round(n),0,max);
 const mouse=state.mouse;
 function node(tag,parent,cls='',str=''){
   const el=document.createElement(tag);el.className=cls;el.textContent=str;parent.append(el);return el
 }
 for(const [i,p] of photos.entries()){
   const name=node('h3',$('.names'));
   const mark=node('i',name);mark.style.background=colors[i];
   const text=node('span',name);
   captions.push({name,text});
   const b=node('button',$('.ticks'));b.style.setProperty('--color',colors[i]);node('span',b);
   b.onclick=()=>jump(i);tick.push(b);
   const card=node('button',strip,'print-card'),img=node('img',card);
   img.loading='lazy';img.draggable=false;img.alt=p.alt;img.width=p.w;img.height=p.h;
   card.onclick=e=>{if(!suppressClick||!e.detail)open(i,card)};cards.push(card)
 }
 function translate(){
   photos.forEach((p,i)=>{
     captions[i].text.textContent=p.title;
     tick[i].setAttribute('aria-label',p.title);$('span',tick[i]).textContent=p.title;
     $('img',cards[i]).alt=p.alt
   });
   if(state.opened>=0)updateInfo(state.opened)
 }
 function caption(pos){
   const next=clampIndex(pos),s=clamp(pos/max);
   bar.style.transform=matchMedia('(max-width:760px)').matches?'scaleX('+s+')':'scaleY('+s+')';
   if(next===active)return;
   active=next;
   captions.forEach(({name},i)=>{
     const selected=i===active;
     name.className=i<active?'before':selected?'current':'';
     name.setAttribute('aria-hidden',!selected);
     tick[i].setAttribute('aria-current',selected);
     cards[i].classList.toggle('center',selected);
   });
   $('.prev',$('.controls')).disabled=!active;$('.next',$('.controls')).disabled=active===max;
 }
 function position(){
   const rect=gallery.getBoundingClientRect(),length=gallery.offsetHeight-pin.offsetHeight*(gallery.classList.contains("joined")?2:1);
   return {top:rect.top,length,p:clamp(-rect.top/Math.max(1,length))*max,pinned:rect.top<1.5&&rect.top>=-length-1.5}
 }
 function jump(i,instant=false){
   const {top,length}=position();
   const n=clampIndex(i);
   travelTo(scrollY+top+length*n/max,instant);
   if(instant)update()
 }
 function alignStrip(){
   if(!state.flat||!strip.clientWidth||touchStrip)return;
   const a=cards[0],step=cards[1].offsetLeft-a.offsetLeft;
   strip.scrollLeft=step*state.target
 }
 function update(){
   frame=0;const {p,pinned}=position();
   state.target=p;
   if(p>.05)$('.guide').hidden=true;
   if(state.flat){caption(p);alignStrip()}
   if(!pinned)hover(-1);
 }
 function scroll(){
   if(!frame)frame=requestAnimationFrame(update);
 }
 function fitNames(){
   for(const {name} of captions){
     name.style.fontSize='';
     const avail=$('.names').clientWidth,lines=matchMedia('(max-width:760px) and (min-height:551px)').matches?2:1;
     const natural=parseFloat(getComputedStyle(name).fontSize);
     let fs=natural;
     while(fs>18&&(name.scrollWidth>avail+1||name.offsetHeight>natural*1.1*lines)){
       fs-=2;name.style.fontSize=fs+'px'
     }
   }
 }
 function mode(){
   state.flat=!scene||reduced.matches;
   gallery.classList.toggle('flat',state.flat);
   if(state.flat&&state.visible)fillStrip();
   if(state.flat)hover(-1);
   translate();fitNames();update();scene?.sync()
 }
 function fillStrip(){cards.forEach((card,i)=>{const img=$('img',card);if(!img.hasAttribute('src'))img.src=file(photos[i].id,'sm')})}
 function updateInfo(n){
   const p=photos[n];
   $('.case-count').textContent=t('Кадр ','Frame ')+pad(n+1)+' / 14';
   $('#case-name').textContent=p.title;$('.case-type').textContent=category(p);
   $('.case-description').textContent=p.alt+'.';
   detail.style.setProperty('--accent',colors[n]);
   const image=$('.slot img');image.alt=p.alt;image.src=file(p.id,'sm');
   const full=new Image();full.src=file(p.id);
   full.decode().then(()=>{if(state.opened===n)image.src=full.src}).catch(()=>{});
   panel.scrollTop=0;cancelAnimationFrame(countFrame);
   const [w,h]=$$('.dimensions b'),start=performance.now()+420;
   function count(now){
     const u=reduced.matches?1:1-(1-clamp((now-start)/900))**3;
     w.textContent=Math.round(p.w*u);h.textContent=Math.round(p.h*u);
     if(u<1)countFrame=requestAnimationFrame(count)
   }
   count(performance.now());
   $$('.facts>*').forEach((el,i)=>{
     el.getAnimations().forEach(a=>a.cancel());
     if(!reduced.matches)el.animate([{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}],{duration:750,delay:420+i*55,easing:'cubic-bezier(.22,1,.36,1)',fill:'backwards'})
   });
 }
 function open(n,source=stage){
   if(state.opened===n)return;
   if(state.opened<0)restore=source;
   dismissNav();hover(-1);
   state.opened=n;
   detail.inert=false;
   header.inert=true;stage.inert=true;
   document.body.classList.add('case-open');
   jump(n,true);updateInfo(n);scene?.measure();
   focus($('.close',detail))
 }
 function close(noFocus=false){
   if(state.opened<0)return;
   state.opened=-1;detail.inert=true;header.inert=false;stage.inert=false;
   document.body.classList.remove('case-open');cancelAnimationFrame(countFrame);
   if(!noFocus)focus(restore)
 }
 const nextCase=d=>open((state.opened+d+photos.length)%photos.length);
 $('.next',detail).onclick=()=>nextCase(1);$('.prev',detail).onclick=()=>nextCase(-1);
 $('.slot').onclick=$('.enlarge').onclick=()=>lightbox(photos,state.opened,i=>{if(state.opened>=0)open(i)});
 detail.onclick=e=>{if(e.target===detail||e.target.closest('.close'))close()};
 $('.next',$('.controls')).onclick=()=>jump(active+1);$('.prev',$('.controls')).onclick=()=>jump(active-1);
 document.addEventListener('language',()=>{translate();fitNames()});
 document.addEventListener('navigate',()=>{close(true)});
 document.addEventListener('keydown',e=>{
   if(document.querySelector('dialog[open]')||document.body.classList.contains('menu-open')||e.metaKey||e.altKey||e.ctrlKey)return;
   const step=['ArrowDown','ArrowRight','PageDown'].includes(e.key)?1:['ArrowUp','ArrowLeft','PageUp'].includes(e.key)?-1:0;
   if(state.opened>=0){
     trap(e,detail);
     if(e.key==='Escape'){e.preventDefault();close()}
     else if(step){e.preventDefault();nextCase(step)}
     else if(['Home','End',' '].includes(e.key)&&!e.target.closest('button'))e.preventDefault();
     return
   }
   if(!position().pinned||!$('#contacts').inert)return;
   const interactive=e.target.closest('a,button');
   if(step||['Home','End'].includes(e.key)){
     if(interactive&&!pin.contains(e.target))return;
     if((e.key==='PageDown'&&active===max)||(e.key==='PageUp'&&!active))return;
     e.preventDefault();jump(step?active+step:e.key==='Home'?0:max)
   }else if(!interactive&&(e.key==='Enter'||e.key===' ')){e.preventDefault();open(active)}
 });
 // Native wheel motion continues across the gallery boundary. Only explicit
 // navigation (arrows, ticks or a horizontal swipe) targets a particular print.
 function hover(i){
   if(state.over===i)return;
   state.over=i;stage.classList.toggle('hover',i>=0);
   follow.classList.toggle('on',i>=0);
   if(i>=0){$('i',follow).style.background=colors[i];$('span',follow).textContent=photos[i].title}
 }
 let fx=0,fy=0;
 function trackFollow(){
   if(state.over<0)return;
   fx+=(Math.min(innerWidth-follow.offsetWidth-12,mouse.clientX+18)-fx)*.22;
   fy+=(Math.min(innerHeight-follow.offsetHeight-12,mouse.clientY+18)-fy)*.22;
   follow.style.transform='translate3d('+fx+'px,'+fy+'px,0)'
 }
 function point(e){
   const r=stage.getBoundingClientRect();mouse.x=(e.clientX-r.left)/r.width*2-1;
   mouse.y=1-(e.clientY-r.top)/r.height*2;
   mouse.clientX=e.clientX;mouse.clientY=e.clientY;mouse.inside=e.pointerType==='mouse';
   if(state.over<0){fx=e.clientX;fy=e.clientY}
 }
 stage.addEventListener('pointerdown',e=>{
   if(e.button!==0)return;
   suppressClick=false;point(e);pressed={startX:e.clientX,startY:e.clientY,x:e.clientX,y:e.clientY,i:active};state.dragging=false;
   if(!state.flat||e.pointerType==='mouse')e.target.setPointerCapture(e.pointerId)
 });
 stage.addEventListener('pointermove',e=>{
   point(e);
   if(!pressed)return;
   if(Math.hypot(e.clientX-pressed.startX,e.clientY-pressed.startY)>5)state.dragging=true;
   if(!state.dragging)return;
   suppressClick=true;stage.classList.add('dragging');hover(-1);
   if(e.pointerType==='mouse'){
     const dy=e.clientY-pressed.y,dx=e.clientX-pressed.x;
     travelTo(scrollY-(dy*2.2+dx*1.4),true);pressed.x=e.clientX;pressed.y=e.clientY;

   }
 });
 function release(e){
   if(!pressed)return;
   const down=pressed;pressed=null;
   if(e.type==='pointerup'&&state.dragging&&!state.flat&&e.pointerType!=='mouse'&&Math.abs(e.clientX-down.startX)>30){
     jump(down.i-Math.sign(e.clientX-down.startX))
   }
   stage.classList.remove('dragging');state.dragging=false;scroll()
 }
 for(const name of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(name,release);
 // Wait for click so the tap that opens a print cannot also activate its zoom control.
 stage.addEventListener('click',e=>{
   if(suppressClick||state.flat||state.opened>=0)return;
   point(e);
   const hit=scene.pick();
   if(hit>=0)open(hit)
 });
 stage.onpointerleave=()=>{mouse.inside=false;mouse.x=mouse.y=0;hover(-1)};
 let touchStrip=false,stripTimer;
 let stripMoving=false;
 strip.addEventListener('touchstart',()=>{touchStrip=true;stripMoving=false},{passive:true});
 for(const type of ['touchend','touchcancel'])strip.addEventListener(type,()=>{
   if(!stripMoving)touchStrip=false
 },{passive:true});
 strip.addEventListener('scroll',()=>{
   if(!touchStrip||!state.flat)return;
   stripMoving=true;clearTimeout(stripTimer);stripTimer=setTimeout(()=>{
    touchStrip=false;jump(strip.scrollLeft/(cards[1].offsetLeft-cards[0].offsetLeft),true)
   },115)
 },{passive:true});
 reduced.addEventListener('change',mode);addEventListener('scroll',scroll,{passive:true});
 new ResizeObserver(()=>{fitNames();update();scene?.measure()}).observe(pin);
 inView(pin,visible=>{
   state.visible=visible;
   if(visible){if(state.flat)fillStrip();update()}
   else hover(-1)
 });
 lazy(gallery,async()=>{
  const {createVortex}=await import('./vortex.js');
  scene=createVortex(stage,state,{caption,hover,trackFollow,unavailable(){scene=null;mode()}});
  mode()
 },'65% 0px');
 mode()
}
