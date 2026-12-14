import {$, $$, reduced, focus, inView, file} from './ui.js';
import {bindVeil} from './motion.js';

export function mountSeries(){
 const section=$('#featured'),title=$('#featured-title'),scene=$('#featured-scene');
 const stories=$$('.story',scene);
 const sheet=document.createElement('div'),tabs=document.createElement('div');
 sheet.className='folio-sheet series-sheet';
 section.classList.add('folio');
 section.append(sheet);
 sheet.append(title,tabs,scene);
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
 function switchPrints(previous,index,direction){
  const fold=stories[previous].animate([
   {opacity:1,transform:'none',filter:'none'},
   {opacity:0,transform:'scale(.72)',filter:'blur(17px)'}
  ],{duration:330,easing:'ease-in',fill:'forwards'});
  animations.push(fold);
  fold.onfinish=()=>{if(current!==previous)stories[previous].hidden=true};
  const offsets=[0,1,-1];
  frames[index].forEach((photo,i)=>{
   const x=offsets[i],lift=x?'var(--lift,0%)':'0%';
   if(x)animations.push(frames[previous][i].animate([
    {transform:'none'},{transform:'translate('+x*70+'%,var(--lift,0%)) rotate('+x*12+'deg)'}
   ],{duration:330,easing:'ease-in'}));
   animations.push(photo.animate([
    {opacity:0,filter:'blur(19px)',transform:'translate('+(x*80+direction*8)+'%,'+lift+') rotate('+(x*15+direction*4)+'deg) scale(.60)'},
    {opacity:1,filter:'none',transform:'none'}
   ],{duration:680,delay:180+(x?120+x*direction*35:0),fill:'backwards',easing}));
  });
 }

 function stop(){
  for(const animation of animations)animation.cancel();
  animations=[];
 }
 function activate(index,animate,direction=Math.sign(index-current)){
  if(index===current)return;
  const previous=current;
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
  if(animate)switchPrints(previous,index,direction);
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
 tabs.addEventListener('keydown',event=>{
  if(event.key==='ArrowLeft')step(-1);
  else if(event.key==='ArrowRight')step(1);
  else if(event.key==='Home')activate(0,!reduced.matches);
  else if(event.key==='End')activate(stories.length-1,!reduced.matches);
  else return;
  event.preventDefault();
  focus(buttons[current]);
 });

 let touch;
 scene.addEventListener('touchstart',event=>{
  touch=event.touches.length===1?event.touches[0]:null;
 },{passive:true});
 scene.addEventListener('touchend',event=>{
  if(!touch)return;
  const dx=event.changedTouches[0].clientX-touch.clientX;
  const dy=event.changedTouches[0].clientY-touch.clientY;
  touch=null;
  if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5)step(-Math.sign(dx));
 },{passive:true});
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
