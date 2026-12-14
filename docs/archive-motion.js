import {$,$$,file,focus,inView,pad,reduced,shots,smooth,t} from './ui.js';
import {bindVeil,travelTo} from './motion.js';
import {bindPrintGestures} from './series.js';

// A short sequence for the scroll. The arrows and drag can reach every image
// without asking readers to scroll through 51 screenfuls before the journal.
const opening=['archive-13','archive-21','archive-04','archive-31','archive-15','archive-18','archive-06','archive-29','archive-17'];
const photos=[...opening.map(id=>shots.find(p=>p.id===id)),...shots.filter(p=>!opening.includes(p.id))];
const wrap=i=>((i%photos.length)+photos.length)%photos.length;

export function mountArchiveMotion(lightbox){
 const archive=$('#archive'),heading=$('#archive-heading'),details=$('#archive-details');
 const sheet=document.createElement('div');
 sheet.className='folio-sheet archive-sheet';
 sheet.innerHTML=`
  <div class="archive-arc"><div class="arc-plane"></div></div>
  <div class="arc-bar">
   <div class="arc-index" aria-hidden="true"><b></b><i></i>${pad(photos.length)}</div>
   <div class="arc-title"></div>
   <div class="arc-controls">
    <button type="button" class="pill round arc-prev" data-aria-ru="Предыдущее фото" data-aria-en="Previous photo"><svg aria-hidden="true"><use href="#i-left"/></svg></button>
    <button type="button" class="pill round arc-next" data-aria-ru="Следующее фото" data-aria-en="Next photo"><svg aria-hidden="true"><use href="#i-right"/></svg></button>
   </div>
  </div>`;
 archive.classList.add('folio');
 heading.before(sheet);sheet.prepend(heading);
 // The filtered count takes the place of the collection total in the heading.
 $('sup',heading).after($('#archive-progress'));
 bindVeil(archive);
 const arc=$('.archive-arc'),plane=$('.arc-plane'),bar=$('.arc-bar'),title=$('.arc-title'),number=$('.arc-index b');
 const cards=photos.map(({id,w,h},index)=>{
  const card=document.createElement('button'),image=new Image();
  card.type='button';card.className='arc-photo';card.dataset.index=index;
  card.hidden=true;card.tabIndex=-1;
  image.alt='';image.decoding='async';image.loading='lazy';image.draggable=false;
  card.append(image);plane.append(card);
  return {id,card,image,ratio:w/h,width:0};
 });
 let active=-1,perspective,trigger,nudge,goal,cover,caption,settling=false;
 let near=location.hash==='#archive',visible=new Set(),compact=false;
 const saveData=navigator.connection?.saveData;
 const scroll={position:0},hand={offset:0};
 const position=()=>scroll.position+hand.offset;
 const ease=getComputedStyle(archive).getPropertyValue('--out').trim();
 function name(){
  cards.forEach(({card},i)=>card.setAttribute('aria-label',t('Открыть фото «','Open photo “')+photos[i].title+t('»','”')));
  if(active>=0)title.textContent=photos[active].title;
 }
 document.addEventListener('language',name);
 name();

 function select(index){
  if(active===index)return;
  const previous=cards[active]?.card,card=cards[index].card;
  const returnFocus=previous===document.activeElement;
  if(previous){previous.removeAttribute('aria-current');previous.tabIndex=-1}
  active=index;card.setAttribute('aria-current','true');card.tabIndex=0;
  if(returnFocus)focus(card);
  title.textContent=photos[index].title;
  number.textContent=pad(index+1);
  bar.style.setProperty('--fraction',(index+1)/photos.length);
  caption?.cancel();
  if(previous&&!reduced.matches)caption=title.animate([
   {opacity:.45,transform:'translateY(-8px)',filter:'blur(6px)'},
   {opacity:1,transform:'none',filter:'none'}
  ],{duration:340,easing:ease});
 }

 function draw(){
  if(!cover||!perspective||settling)return;
  const pos=position(),base=Math.floor(pos),fraction=pos-base;
  select(wrap(Math.round(pos)));
  // Linger in the focal plane, with continuous travel between exposures.
  const phase=.34*fraction+.66*smooth(.12,.88,fraction);
  const views=[],nextVisible=new Set();
  // Only the two nearest pairs are within reach on a portrait screen.
  const reach=compact?2:4;
  for(let n=1-reach;n<=reach;n++){
   const {card,image,id,width,ratio,height}=cards[wrap(base+n)];
   const distance=phase-n,depth=Math.abs(distance);
   if(depth>=reach-.1)continue;
   nextVisible.add(card);
   if(card.hidden)card.hidden=false;
   if(near){
    if(!image.src){
     image.fetchPriority=depth<.5?'high':'low';
     image.loading='eager';
     image.src=file(id,'sm');
    }
    // Keep out-of-focus prints on previews, including on high-DPI phones.
    const needed=Math.max(width,height*ratio)*Math.min(devicePixelRatio,2);
    if(!saveData&&depth<.45&&!image.srcset&&needed>960*Math.min(1,ratio))image.srcset=file(id)+' 1x';
   }
   const edge=smooth(0,1.42,depth),far=Math.max(0,depth-1);
   const scale=1-.12*edge,setback=.39*edge+.23*far;
   const angle=Math.sign(distance)*(33*edge+5*far);
   const radius=width*.5*scale/(1+setback);
   const half=radius*Math.cos(angle*Math.PI/180);
   const skew=radius*Math.sin(angle*Math.PI/180)/perspective;
   views[n+4]={card,depth,edge,scale,setback,angle,half,skew};
  }
  for(const card of visible)if(!nextVisible.has(card))card.hidden=true;
  visible=nextVisible;

  // Rotating a print shifts both of its projected edges. Space those
  // edges rather than the unrotated boxes to keep portrait prints touching.
  const overlap=(a,b)=>.34*Math.min(a.half,b.half);
  const a=views[4],b=views[5],r=1-a.skew,l=1+b.skew;
  const gap=(a.half/r+b.half/l-overlap(a,b))/(phase/r+(1-phase)/l);
  a.x=gap*phase;
  b.x=gap*(phase-1);
  for(const sign of [-1,1]){
   for(let i=sign===1?3:6;views[i];i-=sign){
    const prev=views[i+sign],next=views[i];
    const boundary=(prev.x+sign*prev.half)/(1+sign*prev.skew);
    next.x=(boundary-sign*overlap(prev,next))*(1-sign*next.skew)+sign*next.half;
   }
  }
  views.forEach(({card,depth,edge,scale,setback,angle,x})=>{
   const blur=(compact?7:10)*smooth(.25,1.48,depth)+3*Math.max(0,depth-1);
   card.style.zIndex=String(1000-Math.round(200*depth));
   card.style.opacity=(1-.18*edge)*(1-smooth(compact?1.38:2.4,reach-.1,depth));
   card.style.filter=blur<.03?'none':'blur('+blur.toFixed(2)+'px)';
   card.style.transform='translate(-50%,-50%) translate3d('+(x*(1+setback))+'px,0,'+
    (-setback*perspective)+'px) rotateY('+angle+'deg) scale('+scale+')';
  });
 }
 function measure(){
  const width=arc.clientWidth,height=arc.clientHeight;
  if(!width||!height)return;
  compact=width<innerHeight&&width<=900;
  perspective=Math.max(width*1.14,800);
  plane.style.perspective=perspective+'px';
  const span=width*(compact?.82:.58);
  for(const item of cards){
   // Keep the whole print on wide displays. A taller crop in portrait mode
   // leaves space for both neighbours and opens to the full photo on tap.
   const ratio=compact?Math.min(item.ratio,Math.max(1.02,span/(height*.76))):item.ratio;
   item.width=Math.min(span,height*ratio);
   item.height=item.width/ratio;
   item.card.style.width=item.width+'px';
   item.card.style.height=item.height+'px';
  }
  draw();
 }
 new ResizeObserver(measure).observe(arc);
 // Have the first prints decoded when the archive enters, without competing
 // with the initial gallery and camera downloads.
 inView(archive,within=>{near=within;if(near)draw()},Math.ceil(innerHeight*1.6)+'px 0px');

 // A hand gesture can take over while the scroll scrub is still catching up.
 // Finish the scrub and transfer its remaining distance to the hand offset,
 // keeping the exact print and position that were under the finger.
 function takeOver(){
  const tween=trigger?.scrollTrigger?.getTween();
  if(!tween?.isActive())return;
  const pos=position();
  settling=true;
  tween.progress(1);
  settling=false;
  hand.offset=pos-scroll.position;
 }
 function go(index){
  takeOver();
  nudge?.kill();
  goal=index;
  const offset=index-scroll.position;
  if(!window.gsap||reduced.matches){hand.offset=offset;draw();return}
  nudge=gsap.to(hand,{offset,duration:.68,ease:'power3.out',onUpdate:draw,onComplete:()=>{nudge=null}});
 }
 function step(delta){go((nudge?goal:Math.round(position()))+delta)}
 $('.arc-prev').onclick=()=>step(-1);
 $('.arc-next').onclick=()=>step(1);
 sheet.addEventListener('keydown',event=>{
  if(!cover||event.ctrlKey||event.altKey||event.metaKey||event.target.closest('#archive-toggle'))return;
  if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
  event.preventDefault();
  step(event.key==='ArrowRight'?1:-1);
 });
 let baseOffset,baseIndex,dragSpan;
 bindPrintGestures(arc,step,{
  begin(){
   takeOver();
   nudge?.kill();nudge=null;
   baseOffset=hand.offset;
   baseIndex=Math.round(position());
   dragSpan=Math.min(460,arc.clientWidth*.55);
  },
  move(dx){
   hand.offset=baseOffset+dx/dragSpan;
   draw();
  },
  end(direction){
   const target=Math.round(position());
   go(target===baseIndex?target+direction:target);
  }
 });
 arc.addEventListener('click',event=>{
  const card=event.target.closest('.arc-photo');
  if(!card)return;
  const index=Number(card.dataset.index);
  if(index!==active){
   const delta=wrap(index-active);
   step(delta>photos.length/2?delta-photos.length:delta);
   return;
  }
  // Keep the frame under the viewer in sync, so dismissal flies into
  // the correct print even after swiping to another photo.
  function center(i){
   takeOver();
   nudge?.kill();nudge=null;
   hand.offset=i-scroll.position;
   draw();
   return cards[i].card;
  }
  lightbox(photos,index,center,center);
 });

 function configure(){
  const index=Math.max(0,active);
  const auto=cover&&!reduced.matches&&!!(window.gsap&&window.ScrollTrigger);
  trigger?.scrollTrigger.kill();trigger=null;
  nudge?.kill();nudge=null;
  scroll.position=0;hand.offset=index;
  archive.classList.toggle('arc-scroll',auto);
  if(!cover)return;
  measure();
  if(auto)trigger=gsap.to(scroll,{
   position:opening.length-1,ease:'none',onUpdate:draw,
   scrollTrigger:{
    trigger:archive,start:'top top',end:()=>'+='+(archive.offsetHeight-sheet.offsetHeight),
    // A refresh can seek the tween silently halfway through a scrub.
    scrub:1.5,onRefresh:draw
   }
  });
 }
 let toggled=false,transitions=[];
 $('#archive-toggle').addEventListener('click',()=>{toggled=true},true);
 function stop(){
  for(const animation of transitions)animation.cancel();
  transitions=[];caption?.cancel();
 }
 document.addEventListener('archivechange',()=>{
  if(cover===details.hidden)return;
  stop();
  const align=toggled&&archive.getBoundingClientRect().top<0;
  cover=details.hidden;
  arc.hidden=bar.hidden=!cover;
  archive.classList.toggle('archive-cover',cover);
  $('use',$('#archive-toggle')).setAttribute('href',cover?'#i-grid':'#i-close');
  configure();
  if(align)travelTo(archive,true);
  if(toggled&&!reduced.matches){
   const surfaces=cover?[arc,bar]:[$('.toolbar',details),...$$('.photo:not([hidden]) .crop',details).slice(0,8)];
   transitions=surfaces.map((surface,i)=>surface.animate([
    {opacity:0,transform:'translateY(25px) scale(.89)',filter:'blur(10px)'},
    {opacity:1,transform:'none',filter:'none'}
   ],{duration:550,delay:i*28,easing:ease,fill:'backwards'}));
  }
  toggled=false;
 });
 let pausedOffset,pausedIndex;
 reduced.addEventListener('change',()=>{
  stop();
  if(reduced.matches){
   pausedOffset=hand.offset;
   pausedIndex=active;
  }
  const index=active;
  configure();
  if(!trigger||pausedOffset===undefined)return;
  // Wait until the pins and reading position have both been restored.
  // Below the section, the scrub itself contributes the last eight frames.
  document.addEventListener('layoutrestored',()=>{
   if(!trigger||archive.getBoundingClientRect().bottom>0)return;
   hand.offset=pausedOffset+index-pausedIndex;
   draw();
  },{once:true});
 });
}
