import {partPicker} from './camera-parts.js';
import {$,$$,inView,reduced,smooth} from './ui.js';
import {bindVeil,travelTo,joinScenes,passage} from './motion.js';

const assembled=72,last=330;
const url=frame=>'assets/camera-sequence/'+String(frame).padStart(3,'0')+'.webp?v=orbit27';
const stops=[assembled,142,171,221,288];
const ranges=[assembled,122,158,192,234];

// Three transfers, one per sequence, instead of a round trip for every frame.
// pack_camera.py stores WebP bytes verbatim in consecutive ZIP entries. Slice
// the payloads without expanding the whole film into uncompressed bitmaps.
async function preload(frames,name,first,last,size,signal){
 const src='assets/camera-sequence/'+name+size+'.zip?v=orbit27';
 const response=await fetch(src,{signal,priority:first===0?'auto':'low'});
 if(!response.ok)throw new Error('Camera sequence unavailable');
 const bytes=new DataView(await response.arrayBuffer());
 const pack=new Blob([bytes]);
 let offset=0;
 for(let i=first;i<=last;i++){
  if(bytes.getUint32(offset,true)!==0x04034b50||bytes.getUint32(offset+6,true)!==0)
   throw new Error('Expected uncompressed camera frames');
  const start=offset+30+bytes.getUint16(offset+26,true)+bytes.getUint16(offset+28,true);
  offset=start+bytes.getUint32(offset+18,true);
  if(offset>pack.size)throw new Error('Incomplete camera sequence');
  frames[i]=pack.slice(start,offset,'image/webp');
 }
}

function playback(frames,paint,onFailure){
 const decoded=new Map(),pending=new Set();
 let requested=0,direction=1,disposed=false,displayed=-1;
 function display(index){
  displayed=index;
  paint(index,decoded.get(index));
 }
 function fill(){
  if(disposed)return;
  for(const [index,image] of decoded){
   if(Math.abs(index-requested)>7){image.close();decoded.delete(index)}
  }
  for(const step of [0,1,2,-1,3,4,-2,5]){
   if(pending.size>=3)break;
   const index=requested+step*direction;
   if(!frames[index]||decoded.has(index)||pending.has(index))continue;
   pending.add(index);
   createImageBitmap(frames[index]).then(image=>{
    if(disposed){image.close();return}
    pending.delete(index);
    decoded.set(index,image);
    // Keep progressing during a fast fling even if decoding trails the playhead.
    if(index===requested||Math.abs(index-requested)<Math.abs(displayed-requested))display(index);
    fill();
   }).catch(()=>{if(!disposed)onFailure()});
  }
 }
 return {
  seek(index){
   if(index!==requested)direction=Math.sign(index-requested);
   requested=index;
   if(decoded.has(index))display(index);
   fill();
  },
  dispose(){
   disposed=true;
   for(const image of decoded.values())image.close();
   decoded.clear();
  }
 };
}

// Normalised positions on the rendered viewfinder, mount and sensor assembly.
const anchors=[
 [[72,0.644,0.267],[78,0.638,0.259],[84,0.618,0.241],[90,0.581,0.215],[96,0.54,0.191],[102,0.529,0.185],[108,0.56,0.199],[114,0.599,0.22],[120,0.638,0.241],[125,0.664,0.257]],
 [[119,0.652,0.453],[125,0.66,0.47],[131,0.657,0.482],[137,0.652,0.488],[143,0.652,0.49],[149,0.667,0.492],[155,0.7,0.494],[161,0.746,0.494]],
 [[155,0.495,0.564],[161,0.487,0.563],[167,0.477,0.563],[173,0.466,0.565],[179,0.453,0.571],[185,0.437,0.583],[191,0.42,0.599],[195,0.408,0.611]],
 [[189,0.518,0.514],[195,0.52,0.509],[201,0.525,0.503],[207,0.531,0.498],[213,0.535,0.495],[219,0.536,0.494],[221,0.537,0.494]]
];
function anchorAt(stage,frame){
 const path=anchors[stage];
 const end=path.findIndex(([index])=>index>=frame);
 if(end<=0)return end===0?path[0].slice(1):path.at(-1).slice(1);
 const [a,x,y]=path[end-1],[b,u,v]=path[end];
 const ratio=(frame-a)/(b-a);
 return [x+(u-x)*ratio,y+(v-y)*ratio];
}

// Render-space centre and half extents of the eyepiece, then the LCD edges.
const optics=[
 [0.6113,0.2767,0.0181,0.0266,0.4985,0.426,0.6583,0.7023],
 [0.602,0.2712,0.0199,0.0266,0.4807,0.4205,0.6562,0.7054],
 [0.5926,0.2658,0.0216,0.0267,0.4632,0.4155,0.6539,0.7084],
 [0.5832,0.2602,0.0233,0.0269,0.446,0.4108,0.6514,0.7114],
 [0.5737,0.2548,0.025,0.0272,0.4292,0.4067,0.6488,0.7143],
 [0.5643,0.2495,0.0266,0.0276,0.4129,0.4032,0.646,0.7172],
 [0.5548,0.2443,0.0281,0.0281,0.3971,0.4003,0.6431,0.7202],
 [0.5455,0.2393,0.0296,0.0287,0.3818,0.3979,0.6401,0.7234],
 [0.5362,0.2346,0.031,0.0294,0.3671,0.3962,0.637,0.7267],
 [0.5271,0.2301,0.0323,0.0302,0.353,0.395,0.6337,0.7303],
 [0.5179,0.226,0.0336,0.031,0.3395,0.3944,0.6301,0.7341],
 [0.5086,0.2223,0.0347,0.0319,0.3264,0.3941,0.6261,0.738],
 [0.4994,0.2188,0.0358,0.0328,0.314,0.3942,0.622,0.7421],
 [0.4903,0.2157,0.0367,0.0337,0.3022,0.3945,0.6175,0.7463],
 [0.4811,0.2128,0.0375,0.0345,0.2909,0.395,0.6127,0.7506],
 [0.4721,0.2103,0.0382,0.0354,0.2803,0.3956,0.6076,0.7549],
 [0.4632,0.2082,0.0389,0.0362,0.2704,0.3964,0.6022,0.7593],
 [0.4544,0.2063,0.0393,0.037,0.2611,0.3973,0.5966,0.7637],
 [0.4459,0.2048,0.0397,0.0377,0.2526,0.3982,0.5909,0.7679],
 [0.4377,0.2037,0.04,0.0383,0.2449,0.3991,0.5851,0.772],
 [0.4299,0.2029,0.0402,0.0389,0.2379,0.4001,0.5793,0.7761],
 [0.4226,0.2033,0.0403,0.0394,0.2319,0.402,0.5736,0.7809],
 [0.416,0.2051,0.0403,0.0399,0.2269,0.4049,0.5683,0.7864],
 [0.4103,0.2084,0.0402,0.0402,0.2232,0.4088,0.5633,0.7925],
 [0.4055,0.2129,0.04,0.0404,0.2208,0.4136,0.5589,0.7989],
 [0.4017,0.2188,0.0397,0.0406,0.2198,0.4192,0.5551,0.8055],
 [0.399,0.2255,0.0393,0.0406,0.2199,0.4254,0.5521,0.8124],
 [0.397,0.2319,0.0391,0.0408,0.22,0.432,0.5503,0.821],
 [0.3961,0.2379,0.0391,0.0411,0.2199,0.4388,0.5501,0.8313],
 [0.3962,0.2435,0.0394,0.0416,0.2197,0.446,0.5515,0.8433],
 [0.3971,0.2488,0.0398,0.0422,0.2191,0.4537,0.5545,0.8572],
 [0.3988,0.2538,0.0405,0.0429,0.2181,0.462,0.5589,0.873],
 [0.4013,0.2586,0.0414,0.0437,0.2167,0.4708,0.5649,0.8907],
 [0.4045,0.2633,0.0425,0.0448,0.2146,0.4804,0.5722,0.9107],
 [0.4083,0.2679,0.0439,0.0459,0.2119,0.4908,0.581,0.933],
 [0.4128,0.2725,0.0455,0.0473,0.2084,0.5021,0.591,0.9579],
 [0.4177,0.2771,0.0474,0.0488,0.204,0.5145,0.6024,0.9857],
 [0.423,0.2818,0.0495,0.0505,0.1986,0.5281,0.6149,1.0166],
 [0.4283,0.2868,0.0519,0.0524,0.1919,0.5431,0.6283,1.0512],
 [0.4336,0.2921,0.0545,0.0546,0.1839,0.5597,0.6425,1.0899],
 [0.4388,0.2978,0.0574,0.057,0.1742,0.5781,0.6577,1.1332],
 [0.4439,0.3039,0.0607,0.0598,0.1628,0.5986,0.6738,1.1818],
 [0.4488,0.3105,0.0643,0.0629,0.1492,0.6215,0.6911,1.2364],
 [0.4534,0.3177,0.0684,0.0665,0.1332,0.6472,0.7096,1.298],
 [0.4577,0.3257,0.073,0.0705,0.1143,0.676,0.7296,1.3675],
 [0.4617,0.3343,0.0782,0.0752,0.0922,0.7086,0.7514,1.4462],
 [0.4654,0.3438,0.0841,0.0806,0.0662,0.7454,0.7753,1.5357],
 [0.4686,0.3541,0.0908,0.0868,0.0358,0.7872,0.8017,1.6378],
 [0.4714,0.3653,0.0986,0.094,0.0002,0.8347,0.8314,1.7551],
 [0.4738,0.3773,0.1076,0.1025,-0.0417,0.889,0.8653,1.8905],
 [0.4759,0.3903,0.1181,0.1124,-0.0908,0.9513,0.9042,2.0479],
 [0.4776,0.4043,0.1304,0.124,-0.1484,1.023,0.9495,2.2318],
 [0.479,0.4195,0.1449,0.1378,-0.2161,1.1057,1.0028,2.4479],
 [0.4802,0.4357,0.162,0.1541,-0.2963,1.2016,1.0654,2.7016],
 [0.4811,0.453,0.1822,0.1734,-0.3915,1.3129,1.1388,2.9992],
 [0.4814,0.4708,0.2059,0.196,-0.5041,1.4414,1.2244,3.3469],
 [0.4809,0.4886,0.2336,0.2224,-0.6361,1.588,1.3232,3.7487],
 [0.4792,0.5052,0.2651,0.2524,-0.7875,1.7514,1.4346,4.2027],
 [0.4765,0.5184,0.2997,0.2853,-0.9544,1.9256,1.5559,4.6956],
 [0.4737,0.5252,0.3352,0.3191,-1.1255,2.0979,1.6803,5.1947],
 [0.4712,0.5278,0.3677,0.35,-1.282,2.2519,1.7941,5.6475],
 [0.4693,0.5296,0.3913,0.3725,-1.3956,2.3636,1.8768,5.9763],
 [0.4687,0.5303,0.4,0.3808,-1.4379,2.4051,1.9076,6.0986]
];

export function mountCamera(){
 const section=$('#camera'),stage=$('.camera-stage',section),poster=$('.camera-poster',stage);
 const canvas=$('canvas',stage),context=canvas.getContext('2d');
 const notes=$$('.camera-note',stage);
 const playhead={frame:assembled},entrance={frame:0,mix:0};
 let intro,catchUp,armed=true,ready=false,detach,release;
 const firstPaint=new Promise(resolve=>{release=resolve});
 let opening=document.documentElement.classList.contains('starting');
 const direct=location.hash==='#camera';
 let preview=assembled,peak=0;
 let width,height,targets,player,tween,request,near=direct,failed=false,shown=-1;
 let stillImage;
 if(!context)return;
 const pickPart=partPicker(stage,canvas);
 const series=$('#featured'),sheet=$('.series-sheet',series);
 const lead=()=>$('.story:not([hidden]):not([inert]) .photo img',series);
 let finderReady=false,portal=null;
 function revealSeries(trigger){
  const remaining=trigger.end-scrollY;
  const complete=remaining<1;
  const inside=!complete&&portal&&remaining<height*1.7;
  series.classList.toggle('in-finder',!complete);
  if(series.inert!==!complete)series.inert=!complete;
  sheet.style.setProperty('--portal-y',inside?-remaining+'px':'0px');
  if(complete)sheet.style.removeProperty('--aperture');
  else sheet.style.setProperty('--aperture',inside?portal:'inset(50%)');
 }
 function finder(index,left,top,w,h){
  portal=null;
  if(index<268)return;
  const [u,v,r,s,x0,y0,x1,y1]=optics[index-268];
  const photo=lead();
  function screen(x,y,sw,sh,amount){
   if(!photo?.naturalWidth||amount<=0)return;
   const scale=Math.max(sw/photo.naturalWidth,sh/photo.naturalHeight);
   const iw=photo.naturalWidth*scale,ih=photo.naturalHeight*scale;
   context.save();
   context.beginPath();
   context.roundRect(x,y,sw,sh,sh*.055);context.clip();
   context.globalAlpha=amount;
   context.drawImage(photo,x+(sw-iw)/2,y+(sh-ih)/2,iw,ih);
   context.restore();
  }
  if(index<310)screen(left+w*x0,top+h*y0,w*(x1-x0),h*(y1-y0),.82*smooth(276,286,index)*(1-smooth(298,310,index)));
  const x=left+w*u,y=top+h*v,rx=w*r,ry=h*s;
  screen(x-rx,y-ry,2*rx,2*ry,smooth(281,302,index));
  if(!tween||index<318||!photo)return;
  // Match the first print to the image inside the eyepiece before unfolding
  // the rest of the sheet. Measure its parent, which has no optical offset.
  const box=photo.closest('.photo').getBoundingClientRect();
  const base=sheet.getBoundingClientRect();
  const ch=photo.parentElement.offsetHeight;
  const q=1-smooth(318,330,index);
  const fit=Math.max(2*rx/box.width,2*ry/ch);
  const dx=x-(box.left-base.left+box.width/2);
  const dy=y-(box.top-base.top+ch/2);
  const edges=[y-ry,width-x-rx,height-y-ry,x-rx].map(v=>Math.max(0,v*q)+'px');
  portal='inset('+edges.join(' ')+' round '+(rx*.11*q)+'px)';
  sheet.style.setProperty('--aim',dx*q+'px '+dy*q+'px');
  sheet.style.setProperty('--magnification',1+(fit-1)*q*q);
  sheet.style.setProperty('--focus',Math.sin(q*Math.PI)*4+'px');
  sheet.style.setProperty('--periphery',q*16+'px');
 }


 function measure(){
  width=stage.clientWidth;height=stage.clientHeight;
  const density=Math.min(devicePixelRatio,2,1920/width);
  canvas.width=Math.round(width*density);
  canvas.height=Math.round(height*density);
  context.setTransform(density,0,0,density,0,0);
  targets=notes.map(note=>{
   if(width<=height)return [note.offsetLeft+note.offsetWidth/2,note.offsetTop];
   return [note.offsetLeft+(note.offsetLeft<width/2?note.offsetWidth:0),note.offsetTop+note.offsetHeight*.5];
  });
  shown=-1;
  if(player)player.seek(preview);
  else if(stillImage)paint(stillImage.index,stillImage.image);
 }

 function paint(index,image){
  if(index===shown)return;
  shown=index;
  release();
  stage.classList.remove('waiting');
  // Clear the last distant prints even if scrolling stops mid-transition.
  passage.assembly=tween?smooth(21,51,index)*.85:0;
  canvas.dataset.frame=index;
  stage.dataset.progress=Math.max(0,(index-assembled)/(last-assembled));
  const portrait=width<=height;
  const crop=1.22+.52*smooth(36,assembled,index)-.13*smooth(108,141,index)+.16*smooth(171,209,index);
  const normal=portrait?Math.min(width*crop,height*.98):Math.min(width,height*1.6);
  const w=normal+(Math.max(width,height*1.6)-normal)*smooth(306,330,index);
  const h=w*image.height/image.width;
  const left=(width-w)/2,top=height*(portrait?.48:.5)-h/2;
  context.clearRect(0,0,width,height);
  context.drawImage(image,left,top,w,h);
  finder(index,left,top,w,h);
  if(tween?.scrollTrigger)revealSeries(tween.scrollTrigger);
  // Fade a cropped component into the studio backdrop at a letterbox edge.
  if(top>1||left>1){
   context.save();
   const fade=top>1?context.createLinearGradient(0,top,0,top+h):context.createLinearGradient(left,0,left+w,0);
   fade.addColorStop(0,'transparent');
   fade.addColorStop(.085,'black');
   fade.addColorStop(.915,'black');
   fade.addColorStop(1,'transparent');
   context.globalCompositeOperation='destination-in';
   context.fillStyle=fade;
   context.fillRect(0,0,width,height);
   context.restore();
  }
  poster.hidden=true;

  const opacity=smooth(58,assembled,index)*(1-smooth(230,260,index));
  stage.style.setProperty('--settled',opacity);
  stage.style.setProperty('--beam',Math.round(36+28*smooth(0,last,index))+'%');
  for(const [i,note] of notes.entries()){
   const start=ranges[i],end=ranges[i+1];
   // In portrait, all notes share one slot. Finish fading out before replacing text.
   const crossfade=portrait?0:3;
   const alpha=(i===0?opacity:smooth(start-crossfade,start+5,index))*(1-smooth(end-5,end+crossfade,index));
   note.style.opacity=smooth(0,.35,alpha);
   note.style.filter=alpha===1?'none':'blur('+((1-alpha)*14)+'px)';
   note.style.translate='0 '+((alpha-1)*15)+'px';
   note.style.visibility=alpha?'visible':'hidden';
   if(alpha===0)continue;
   const [u,v]=anchorAt(i,index);
   const x=left+w*u,y=top+h*v;
   const [tx,ty]=targets[i];
   context.save();
   context.globalAlpha=alpha;
   context.strokeStyle='rgba(255,215,155,.7)';
   context.lineWidth=1;
   context.beginPath();
   context.moveTo(x,y);
   if(portrait)context.lineTo(tx,ty-18);
   else context.lineTo(tx+(x-tx)*.37,ty);
   context.lineTo(tx,ty);
   context.stroke();
   context.fillStyle='#ffcd89';
   context.beginPath();context.arc(x,y,3,0,2*Math.PI);context.fill();
   context.beginPath();context.arc(x,y,7,0,2*Math.PI);context.stroke();
   context.restore();
  }
  pickPart(index,{left,top,w,h});
 }
 function showStill(index){
  const image=new Image();
  stillImage=null;
  playhead.frame=index;
  image.onload=()=>{
   if(tween||index!==playhead.frame)return;
   stillImage={index,image};
   paint(index,image);
  };
  image.onerror=release;
  image.src=url(index);
 }
 // The entrance plays on its own clock. Wheel/touch input is never trapped.
 // If the visitor scrolls during assembly, catch up to the moving scrub target.
 function seek(frame){
  // On the way back, unfold the lens before it intersects the returning
  // prints. The limit follows the furthest point reached on this visit.
  if(!armed&&passage.position<peak){
   const p=passage.position;
   const limit=23*smooth(.115,.47,p)+(assembled-23)*smooth(.38,peak,p);
   frame=Math.min(frame,limit);
  }
  preview=Math.min(finderReady?last:221,Math.round(frame));
  player?.seek(preview);
 }
 function follow(){
  if(armed||intro||!player||passage.position<.45)return;
  if(!ready){seek(assembled);return}
  // Ease out the scrub lag as the pin releases so the last scroll gesture
  // cannot leave the viewfinder behind the interactive sheet.
  const progress=tween?.scrollTrigger?.progress||0;
  const target=assembled+(last-assembled)*progress;
  const frame=playhead.frame+(target-playhead.frame)*smooth(.86,.99,progress);
  seek(assembled+(frame-assembled)*entrance.mix);
 }
 function resume(){
  if(armed||intro||!ready||catchUp)return;
  if(playhead.frame>assembled+2){
   catchUp=window.gsap.to(entrance,{mix:1,duration:.64,ease:'power2.inOut',onUpdate:follow,onComplete:()=>{catchUp=null}});
  }else{
   entrance.mix=1;
   follow();
  }
 }
 // The first rings enter while the far prints are still spiralling away.
 // Continue on a clock once the body is visible, even if the user stops.
 function enter(position=passage.position){
  if(!player||opening||!tween)return;
  peak=Math.max(peak,Math.min(.76,position));
  if(position<.05){
   if(!armed||preview!==0)rearm();
   return;
  }
  if(position<.45){
   if(armed)seek(23*smooth(.115,.47,position));
   else{
    intro?.pause();
    seek(intro?entrance.frame:assembled);
   }
   return;
  }
  if(!armed){
   if(intro)intro.resume();
   else follow();
   return;
  }
  armed=false;
  // A deep link into the disassembly (or returning from below) is already
  // past the opening. Use the actual playhead instead of replaying the intro.
  if(tween.scrollTrigger.progress>.32){
   entrance.mix=1;
   follow();
   return;
  }
  entrance.frame=Math.max(5,Math.min(preview,23));
  entrance.mix=0;
  seek(entrance.frame);
  intro=window.gsap.to(entrance,{
   frame:assembled,duration:(assembled-entrance.frame)/28,ease:'none',onUpdate:()=>seek(entrance.frame),
   onComplete:()=>{intro=null;seek(assembled);resume()}
  });
 }
 function rearm(){
  intro?.kill();intro=null;
  catchUp?.kill();catchUp=null;
  armed=true;peak=0;
  stage.style.setProperty('--settled',0);
  if(player)seek(0);
 }
 async function load(){
  if(!tween||!near||request||(opening&&!direct))return;
  request=new AbortController();
  const {signal}=request,frames=Array(last+1);
  const size=Math.min(innerWidth,innerHeight)<=600||navigator.connection?.saveData?'-sm':'';
  try{
   await preload(frames,'assembly',0,assembled,size,signal);
   if(signal.aborted)return;
   player=playback(frames,paint,fail);
   // If the visitor arrived before the download finished, continue from
   // the staged poster instead of flashing back to an almost empty frame.
   seek(opening?0:23*smooth(.115,.47,passage.position));
   enter();
   await preload(frames,'exploded',assembled+1,221,size,signal);
   if(signal.aborted)return;
   ready=true;
   resume();
   await preload(frames,'finder',222,last,size,signal);
   if(signal.aborted)return;
   finderReady=true;
   follow();
  }catch{if(!signal.aborted)fail()}
 }
 function fail(){
  failed=true;
  configure();
 }
 function configure(){
  const before=scrollY,oldTop=section.getBoundingClientRect().top;
  const oldHeight=section.offsetHeight;
  const previous=Math.round(playhead.frame);
  detach?.();detach=null;
  rearm();
  ready=finderReady=false;shown=-1;portal=null;
  section.classList.remove('has-reel');
  series.classList.remove('in-finder');
  series.inert=false;
  for(const name of ['--portal-y','--aperture','--focus','--aim','--magnification','--periphery'])sheet.style.removeProperty(name);
  request?.abort();request=null;
  player?.dispose();player=null;
  tween?.scrollTrigger.kill();tween=null;
  if(reduced.matches||failed||!window.ScrollTrigger||!window.gsap||!window.createImageBitmap){
   stage.classList.remove('waiting');
   stage.tabIndex=0;
   poster.src=url(assembled);
   stage.style.setProperty('--settled',1);
   showStill(failed?assembled:stops.reduce((a,b)=>Math.abs(a-previous)<Math.abs(b-previous)?a:b));
  }else{
   section.classList.add('has-reel');
   stage.removeAttribute('tabindex');
   poster.src=url(23);
   poster.hidden=false;
   stage.classList.add('waiting');
   stillImage=null;
   playhead.frame=assembled;
   tween=window.gsap.to(playhead,{
    frame:last,ease:'none',onUpdate:follow,
    scrollTrigger:{
     trigger:stage,pin:true,refreshPriority:1,start:'top top',end:()=>'+='+Math.round(stage.clientHeight*6.3),
     scrub:1.5,onUpdate:revealSeries,onRefresh:self=>{revealSeries(self);follow()}
    }
   });
   tween.scrollTrigger.refresh();
   detach=joinScenes(section,stage,enter);
   load();
  }
  // Preserve the reader's position if a missing bundle removes the pin.
  if(failed&&oldTop<0)travelTo(before+Math.max(oldTop,section.offsetHeight-oldHeight),true);
 }
 function step(direction){
  const next=direction>0?stops.find(frame=>frame>shown+1):stops.findLast(frame=>frame<shown-1);
  if(next==null)return;
  const trigger=tween?.scrollTrigger;
  if(trigger)travelTo(trigger.start+(trigger.end-trigger.start)*(next-assembled)/(last-assembled));
  else showStill(next);
 }
 document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||!['ArrowLeft','ArrowRight'].includes(e.key)||e.target.closest('button,a,input,dialog')||
     document.querySelector('dialog[open]')||e.altKey||e.ctrlKey||e.metaKey)return;
  const rect=stage.getBoundingClientRect();
  if(rect.top>1||rect.bottom<innerHeight*.8)return;
  e.preventDefault();step(e.key==='ArrowRight'?1:-1);
 });
 let touch;
 stage.addEventListener('touchstart',e=>{touch=e.touches[0]},{passive:true});
 stage.addEventListener('touchend',e=>{
  if(!touch||tween)return;
  const dx=touch.clientX-e.changedTouches[0].clientX;
  if(Math.abs(dx)>44&&Math.abs(dx)>Math.abs(touch.clientY-e.changedTouches[0].clientY)*1.5)step(Math.sign(dx));
 },{passive:true});
 bindVeil(section,{enter:false,exit:false});
 measure();
 const resize=new ResizeObserver(measure);
 resize.observe(stage);
 notes.forEach(note=>resize.observe(note));
 configure();
 reduced.addEventListener('change',configure);
 document.addEventListener('site-ready',()=>{
  opening=false;
  load();
  enter();
 },{once:true});
 // Fetch the assembly while the viewer is still looking at the spiral.
 inView(section,visible=>{near=visible;load()},Math.ceil(innerHeight)+'px 0px '+Math.ceil(innerHeight*6.4)+'px 0px');
 if(direct)return firstPaint;
}
