import {travelTo,moving,stopTravel} from './motion.js';
import {$,$$,selection as photos,t,clamp,pad,root,file,reduced,read,save,category,colors,focus,trap,inView,lazy} from './ui.js';

export function mount(lightbox,dismissNav){
 const gallery=$('#gallery'),pin=$('.pin'),stage=$('.stage'),strip=$('.ribbon'),bar=$('.track i');
 const index=$('#index'),list=$('div',index),show=$('#show-index'),detail=$('#case'),panel=$('.panel');
 const follow=$('.follow'),layout=$('#layout'),max=photos.length-1,header=$('.bar');
 const state={target:0,opened:-1,over:-1,mouse:{x:0,y:0,inside:false},flat:true,visible:false,dragging:false};
 let scene,suppressClick=false,active=-1,timer,pressed,restore,flatChosen=read('layout')==='flat',countFrame,frame,skipSnap=false;
 const tick=[],captions=[],rows=[],cards=[];
 const clampIndex=n=>clamp(Math.round(n),0,max);
 const mouse=state.mouse;
 function node(tag,parent,cls='',str=''){
   const el=document.createElement(tag);el.className=cls;el.textContent=str;parent.append(el);return el
 }
 for(const [i,p] of photos.entries()){
   const number=pad(i+1);
   node('span',$('.counter i'),'',number);
   const name=node('h3',$('.names')),meta=node('span',$('.meta'));
   const mark=node('i',name);mark.style.background=colors[i];
   const text=node('span',name);
   captions.push({name,text,meta});
   const b=node('button',$('.ticks'));b.style.setProperty('--color',colors[i]);node('span',b);
   b.onclick=()=>jump(i);tick.push(b);
   const row=node('button',list);row.style.setProperty('--i',i);
   node('span',row,'',number);node('i',row).style.background=colors[i];
   node('strong',row);node('span',row);node('small',row,'',p.w+' × '+p.h);
   row.onpointerenter=e=>{if(e.pointerType==='mouse'&&!index.inert)jump(i)};
   row.onfocus=()=>{if(!index.inert)jump(i)};row.onclick=()=>open(i,show);
   rows.push(row);
   const card=node('button',strip,'print-card'),img=node('img',card);
   img.loading='lazy';img.draggable=false;img.alt=p.alt;img.width=p.w;img.height=p.h;
   card.onclick=e=>{if(!suppressClick||!e.detail)open(i,card)};cards.push(card)
 }
 function translate(){
   photos.forEach((p,i)=>{
     captions[i].text.textContent=p.title;captions[i].meta.textContent=category(p)+'  ·  '+p.w+' × '+p.h;
     tick[i].setAttribute('aria-label',p.title);$('span',tick[i]).textContent=p.title;
     $('strong',rows[i]).textContent=p.title;$('span:nth-child(4)',rows[i]).textContent=category(p);
     $('img',cards[i]).alt=p.alt
   });
   layout.setAttribute('aria-label',flatChosen?t('Показать спираль','Show spiral'):t('Показать ленту','Show strip'));
   $('span',layout).textContent=flatChosen?t('Спираль','Spiral'):t('Лента','Strip');
   if(state.opened>=0)updateInfo(state.opened)
 }
 function caption(pos){
   const next=clampIndex(pos),s=clamp(pos/max);
   bar.style.transform=matchMedia('(max-width:760px)').matches?'scaleX('+s+')':'scaleY('+s+')';
   if(next===active)return;
   active=next;
   $('.counter i').style.transform='translateY('+(-active*1.3)+'em)';
   captions.forEach(({name,meta},i)=>{
     const selected=i===active;
     for(const el of [name,meta]){
       el.className=i<active?'before':selected?'current':'';
       el.setAttribute('aria-hidden',!selected)
     }
     tick[i].setAttribute('aria-current',selected);rows[i].setAttribute('aria-current',selected);
     cards[i].classList.toggle('center',selected);
   });
   $('.prev',$('.controls')).disabled=!active;$('.next',$('.controls')).disabled=active===max;
 }
 function position(){
   const rect=gallery.getBoundingClientRect(),length=gallery.offsetHeight-pin.offsetHeight;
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
   clearTimeout(timer);
   timer=setTimeout(()=>{
     const {p,pinned}=position();
     if(!pinned||moving()||skipSnap||state.opened!==-1||!index.inert||pressed||document.querySelector('dialog[open]'))return;
     if(Math.abs(Math.round(p)-p)>.01)jump(p)
   },170)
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
   state.flat=!scene||reduced.matches||flatChosen;
   gallery.classList.toggle('flat',state.flat);
   layout.hidden=reduced.matches||!scene;
   layout.setAttribute('aria-pressed',flatChosen);
   if(state.flat&&state.visible)fillStrip();
   if(state.flat)hover(-1);
   translate();fitNames();update();scene?.sync()
 }
 function fillStrip(){cards.forEach((card,i)=>{const img=$('img',card);if(!img.hasAttribute('src'))img.src=file(photos[i].id,'sm')})}
 layout.onclick=()=>{flatChosen=!flatChosen;save('layout',flatChosen?'flat':'spiral');mode()};
 function setIndex(on,keyboard=false){
   index.inert=!on;show.setAttribute('aria-expanded',on);
   document.body.classList.toggle('listing',on);
   if(!on)return;
   stopTravel();
   if(!position().pinned)jump(active,true);
   dismissNav();hover(-1);
   list.scrollTop=Math.max(0,rows[active].offsetTop-list.offsetHeight*.4);
   if(keyboard)focus(rows[active])
 }
 show.onclick=e=>setIndex(index.inert,e.detail===0);
 document.addEventListener('pointerdown',e=>{
   if(!index.inert&&!index.contains(e.target)&&!show.contains(e.target))setIndex(false)
 });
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
   dismissNav();setIndex(false);hover(-1);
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
 document.addEventListener('navigate',()=>{setIndex(false);close(true);skipSnap=true;setTimeout(()=>skipSnap=false,800)});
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
   if(!index.inert){
     if(e.key==='Escape'){setIndex(false);focus(show);return}
     if(e.key==='Tab'){trap(e,list);return}
     if(step){e.preventDefault();let i=rows.indexOf(document.activeElement);rows[clampIndex((i<0?active:i)+step)].focus({preventScroll:true});document.activeElement.scrollIntoView({block:'nearest'})}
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
 // Keep precision trackpads on the native scroll path. One wheel detent advances one slot.
 let wheelDest=-1,lastWheel=0;
 pin.addEventListener('wheel',e=>{
   if(e.defaultPrevented||e.ctrlKey||state.opened>=0||!index.inert||!position().pinned||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
   if(!e.deltaMode&&(Math.abs(e.deltaY)<75||!Number.isInteger(e.deltaY)))return;
   const now=performance.now(),dir=Math.sign(e.deltaY);
   const from=now-lastWheel<320?wheelDest:clampIndex(position().p);
   if(from+dir<0||from+dir>max)return;
   e.preventDefault();wheelDest=from+dir;lastWheel=now;jump(wheelDest)
 },{passive:false});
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
   if(e.button!==0||!index.inert)return;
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
   if(e.type==='pointerup'){
     if(!state.dragging&&!state.flat){point(e);const hit=scene.pick();if(hit>=0)open(hit)}
     else if(state.dragging&&!state.flat&&e.pointerType!=='mouse'&&Math.abs(e.clientX-down.startX)>30)jump(down.i-Math.sign(e.clientX-down.startX))
   }
   stage.classList.remove('dragging');state.dragging=false;scroll()
 }
 for(const name of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(name,release);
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
   else{hover(-1);setIndex(false)}
 });
 lazy(gallery,async()=>{
  const {createVortex}=await import('./vortex.js');
  scene=createVortex(stage,state,{caption,hover,trackFollow,unavailable(){scene=null;mode()}});
  mode()
 },'65% 0px');
 mode()
}
