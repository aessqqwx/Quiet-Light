import {$, $$, reduced, focus, inView, file} from './ui.js';
import {bindVeil,stopTravel} from './motion.js';

// Direction is the motion of the prints under the finger. Only a clear
// horizontal gesture belongs to the collection; vertical pans stay native.
export function bindPrintGestures(surface,step,drag){
 let start,dragging=false,ignoreClick=false;
 surface.addEventListener('dragstart',event=>event.preventDefault());
 surface.addEventListener('pointerdown',event=>{
  if(!event.isPrimary||event.button!==0)return;
  start={id:event.pointerId,x:event.clientX,y:event.clientY};
  ignoreClick=false;
 });
 surface.addEventListener('pointermove',event=>{
  if(event.pointerId!==start?.id)return;
  const dx=event.clientX-start.x,dy=event.clientY-start.y;
  if(!dragging){
   if(Math.max(Math.abs(dx),Math.abs(dy))<8)return;
   if(Math.abs(dx)<Math.abs(dy)*1.25){start=null;return}
   dragging=ignoreClick=true;
   surface.setPointerCapture(event.pointerId);
   surface.classList.add('dragging');
   drag?.begin();
  }
  drag?.move(dx);
 });
 function finish(event){
  if(event.pointerId!==start?.id)return;
  // Touch gives the pressed photo implicit capture. Its lost-capture event
  // bubbles up when the parent takes over, well before the finger lifts.
  if(event.type==='lostpointercapture'&&event.target!==surface)return;
  const dx=event.clientX-start.x;
  start=null;
  if(!dragging)return;
  dragging=false;
  surface.classList.remove('dragging');
  const direction=event.type==='pointerup'&&Math.abs(dx)>Math.min(48,surface.clientWidth*.1)?Math.sign(dx):0;
  if(drag)drag.end(direction);
  else if(direction)step(direction);
 }
 for(const type of ['pointerup','pointercancel','lostpointercapture'])surface.addEventListener(type,finish);
 surface.addEventListener('click',event=>{
  if(!ignoreClick||!event.detail)return;
  event.preventDefault();event.stopImmediatePropagation();
 },true);

 // A trackpad can send dozens of inertial events after a single flick.
 let distance=0,locked=false,timer;
 surface.addEventListener('wheel',event=>{
  if(event.ctrlKey||event.metaKey||event.defaultPrevented)return;
  const dx=event.shiftKey&&!event.deltaX?event.deltaY:event.deltaX;
  if(!dx||(!event.shiftKey&&Math.abs(dx)<Math.abs(event.deltaY)*1.25))return;
  if(event.cancelable)event.preventDefault();
  event.stopPropagation();
  clearTimeout(timer);
  timer=setTimeout(()=>{locked=false;distance=0},160);
  if(distance*dx<0){distance=0;locked=false}
  if(locked)return;
  distance+=dx*(event.deltaMode===1?16:event.deltaMode===2?surface.clientWidth:1);
  if(Math.abs(distance)>=22){
   locked=true;
   stopTravel();
   step(-Math.sign(distance));
  }
 },{passive:false});
}

export function mountSeries(){
 const section=$('#featured'),title=$('#featured-title'),scene=$('#featured-scene');
 const stories=$$('.story',scene);
 const sheet=document.createElement('div'),tabs=document.createElement('div');
 sheet.className='folio-sheet series-sheet';
 section.classList.add('folio');
 section.append(sheet);
 const controls=document.createElement('div');
 controls.className='series-controls';
 controls.innerHTML=`
  <button type="button" class="pill round" data-aria-ru="Предыдущая серия" data-aria-en="Previous series"><svg aria-hidden="true"><use href="#i-left"/></svg></button>
  <button type="button" class="pill round" data-aria-ru="Следующая серия" data-aria-en="Next series"><svg aria-hidden="true"><use href="#i-right"/></svg></button>`;
 sheet.append(title,controls,tabs,scene);
 scene.classList.add('series-ready');
 tabs.className='series-tabs';
 tabs.setAttribute('role','tablist');
 tabs.setAttribute('aria-labelledby',title.id);
 const frames=stories.map(story=>{
  $(':scope > div',story).classList.add('series-frames');
  return $$('.photo',story);
 });
 let current=-1,animations=[];
 const easing=getComputedStyle(scene).getPropertyValue('--out').trim();

 // Fold the old triptych into a stack, then draw the next prints out of it.
 // Scroll controls the fan independently, so changing a tab mid-scroll is safe.
 function switchPrints(previous,index,direction,origin){
  const compact=matchMedia('(max-aspect-ratio:1/1)').matches;
  const blur=compact?'blur(9px)':'blur(15px)';
  const offsets=[0,1,-1];
  frames[index].forEach((photo,i)=>{
   const x=offsets[i],lift=x?'var(--lift,0%)':'0%';
   const fold=frames[previous][i].animate([
    origin?.[i]||{opacity:1,transform:'none',filter:'none'},
    {opacity:0,filter:blur,transform:'translate('+(x*62-direction*7)+'%,'+lift+') rotate('+(x*11-direction*3)+'deg) scale(.71)'}
   ],{duration:compact?260:330,easing:'ease-in',fill:'forwards'});
   if(i===0)fold.onfinish=()=>{if(current!==previous)stories[previous].hidden=true};
   animations.push(fold);
   animations.push(photo.animate([
    {opacity:0,filter:blur,transform:'translate('+(x*72+direction*10)+'%,'+lift+') rotate('+(x*14+direction*3)+'deg) scale(.68)'},
    {offset:.32,opacity:1},
    {opacity:1,filter:'none',transform:'none'}
   ],{duration:compact?510:650,delay:(compact?104:145)+(x?85+x*direction*28:0),fill:'backwards',easing}));
  });
 }

 function stop(){
  for(const animation of animations)animation.cancel();
  animations=[];
 }
 function activate(index,animate,direction=Math.sign(index-current)){
  if(index===current)return;
  const previous=current;
  // If a second swipe interrupts the first, fold from the actual pose.
  const origin=animate&&animations.some(a=>a.playState==='running')?frames[previous].map(photo=>{
   const {opacity,filter,transform}=getComputedStyle(photo);
   return {opacity,filter,transform};
  }):null;
  stop();
  current=index;
  sheet.style.setProperty('--series-index',index);
  for(const [i,story] of stories.entries()){
   const active=i===index;
   story.hidden=!active&&(!animate||i!==previous);
   story.inert=!active;
   buttons[i].setAttribute('aria-selected',active);
   buttons[i].tabIndex=active?0:-1;
  }
  if(animate)switchPrints(previous,index,direction,origin);
 }

 const buttons=stories.map((story,i)=>{
  const button=document.createElement('button');
  button.type='button';
  button.id='series-tab-'+i;
  button.setAttribute('role','tab');
  button.append($('h3',story).firstElementChild.cloneNode(true));
  story.id='series-panel-'+i;
  story.setAttribute('role','tabpanel');
  story.setAttribute('aria-labelledby',button.id);
  button.setAttribute('aria-controls',story.id);
  button.addEventListener('click',()=>activate(i,!reduced.matches));
  tabs.append(button);
  return button;
 });
 function step(direction){
  activate((current+direction+stories.length)%stories.length,!reduced.matches,direction);
 }
 sheet.addEventListener('keydown',event=>{
  if(event.ctrlKey||event.metaKey||event.altKey)return;
  const index=frames[current].indexOf(event.target);
  if(event.key==='ArrowLeft')step(-1);
  else if(event.key==='ArrowRight')step(1);
  else if(tabs.contains(event.target)&&event.key==='Home')activate(0,!reduced.matches);
  else if(tabs.contains(event.target)&&event.key==='End')activate(stories.length-1,!reduced.matches);
  else return;
  event.preventDefault();
  if(index>=0)focus(frames[current][index]);
  else if(tabs.contains(event.target))focus(buttons[current]);
 });

 controls.firstElementChild.onclick=()=>step(-1);
 controls.lastElementChild.onclick=()=>step(1);
 bindPrintGestures(scene,direction=>step(-direction));
 reduced.addEventListener('change',()=>{
  if(!reduced.matches)return;
  stop();
  stories.forEach((story,i)=>{story.hidden=i!==current});
 });
 activate(location.hash==='#chapters-title'?1:0,false);
 bindVeil(section,{enter:false});

 // Prepare all three sets as the visitor approaches the section.
 const observer=inView(section,visible=>{
  if(!visible)return;
  observer.disconnect();
  frames.forEach(set=>set.forEach((photo,i)=>{
   const image=$('img',photo),{photo:id,w}=photo.dataset;
   if(i===0){
    image.sizes='(max-aspect-ratio: 1/1) min(94vw,64svh), min(47vw,75svh)';
    image.srcset=file(id,'sm')+' 820w, '+file(id)+' '+w+'w';
   }else image.src=file(id,'sm');
   image.loading='eager';
  }));
 },Math.ceil(innerHeight*2.7)+'px 0px');
}
