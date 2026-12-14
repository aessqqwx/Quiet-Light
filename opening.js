import {$,$$,root,clamp,smooth,reduced,slow,lite,save,selection,previewImage} from './ui.js';
import {pointer} from './motion.js';
const garden=$('.scenery'),cover=$('.cover'),copy=$('.hero-copy'),edge=$('.edge');
const state={pointer,progress:0,burst:false};
function changeMode(){
 root.classList.toggle('still',reduced.matches);
 $$('.low').forEach(el=>el.setAttribute('aria-pressed',String(lite())));
 reduced.dispatchEvent(new Event('change'));
}
$$('.low').forEach(el=>el.onclick=()=>{
 root.classList.toggle('lite');save('lite',lite()?'on':'off');save('motion',lite()?'off':'on');changeMode()
});
slow.addEventListener('change',changeMode);changeMode();

let coverHeight=cover.clientHeight;
function position(){
 const p=clamp(scrollY/Math.max(1,coverHeight));
 if(p===1&&state.progress===1)return;
 state.progress=p;
 const exit=reduced.matches?0:smooth(.015,.57,p);
 copy.style.transform='translate3d(0,'+(-Math.min(innerHeight*.25,200)*exit)+'px,0)';
 copy.style.opacity=1-exit;copy.inert=exit>.92;edge.style.opacity=1-exit;edge.inert=exit>.92;
 garden.style.opacity=1-smooth(.02,.85,p);
 garden.style.visibility=p>=.85?'hidden':'visible';
 if(p>.85)state.burst=false
}
function resizeCover(){coverHeight=cover.clientHeight;position()}
position();addEventListener('scroll',position,{passive:true});addEventListener('resize',resizeCover);
new ResizeObserver(resizeCover).observe(cover);
let loading=false;
function prepare(){
 position();
 if(loading||reduced.matches)return;
 loading=true;
 return import('./atmosphere.js').then(m=>m.gardenScene(garden,state)).catch(()=>{loading=false})
}
const coverReady=prepare();reduced.addEventListener('change',prepare);
// Sound is generated locally. No network request or playback before a gesture.
let ctx,volume,filter;
function startSound(){
 ctx=new AudioContext();volume=ctx.createGain();filter=ctx.createBiquadFilter();filter.frequency.value=1700;
 volume.gain.value=0;volume.connect(filter).connect(ctx.destination);
 for(const [i,hz] of [110,164.81,220.15,277.18,329.63,493.88,659.26].entries()){
   const osc=ctx.createOscillator(),gain=ctx.createGain(),lfo=ctx.createOscillator(),depth=ctx.createGain();
   osc.frequency.value=hz;gain.gain.value=.18/(i+1);depth.gain.value=.165/(i+1);lfo.frequency.value=.034+i*.0187;
   lfo.connect(depth).connect(gain.gain);osc.connect(gain).connect(volume);osc.start();lfo.start()
 }
 const wind=ctx.createBufferSource(),data=ctx.createBuffer(1,ctx.sampleRate*8,ctx.sampleRate);
 const wave=data.getChannelData(0);let v=0;
 for(let i=0;i<wave.length;i++){v=.975*v+.025*(Math.random()*2-1);wave[i]=v*.44}
 wind.buffer=data;wind.loop=true;wind.connect(volume);wind.start()
}
const sound=$('#sound');
sound.onclick=async()=>{
 if(!ctx)startSound();
 const on=sound.getAttribute('aria-pressed')!=='true';
 if(on)await ctx.resume();
 sound.setAttribute('aria-pressed',on);volume.gain.setTargetAtTime(on?.38:0,ctx.currentTime,.25);
 if(!on)setTimeout(()=>{if(sound.getAttribute('aria-pressed')==='false')ctx.suspend()},1300)
};
document.addEventListener('visibilitychange',()=>{if(ctx&&sound.getAttribute('aria-pressed')==='true')document.hidden?ctx.suspend():ctx.resume()});
function scatter(on){state.burst=on;if(filter)filter.frequency.setTargetAtTime(on?250:1700,ctx.currentTime,.3)}
const go=$('#go');
go.onpointerenter=e=>{if(e.pointerType==='mouse')scatter(true)};
go.onpointerleave=go.onpointercancel=go.onblur=()=>scatter(false);
go.onpointerdown=()=>scatter(true);go.onpointerup=e=>{if(e.pointerType!=='mouse')scatter(false)};

// Count completed work, with no minimum duration. Wait for the selected route,
// and leave the rest of the film to its own prefetch and bounded decoder.
export async function openWhenReady({cameraReady,galleryReady}){
 const screen=$('#preloader'),core=$('.load-core',screen);
 const jobs=[document.fonts.load('425 100px Inter'),document.fonts.load('italic 110px Instrument'),
  document.fonts.load('italic 500 76px Cormorant'),$('#arbor').decode(),galleryReady];
 if(coverReady)jobs.push(coverReady);
 if(cameraReady)jobs.push(cameraReady);
 const hash=location.hash;
 if(['','#main','#top','#gallery','#selected-title'].includes(hash)){
  const count=hash==='#gallery'||hash==='#selected-title'?selection.length:4;
  for(const p of selection.slice(0,count))jobs.push(previewImage(p).decode());
  if(!reduced.matches)jobs.push(import('./vortex.js'));
 }else{
  const area=hash.startsWith('#archive')?'#archive':hash==='#featured'?'#featured':hash==='#join'?'#join':'';
  if(area)for(const img of $$('img',$(area)).filter(el=>el.getAttribute('src')).slice(0,4)){
   img.loading='eager';
   jobs.push(img.decode());
  }
 }
 if(!root.classList.contains('starting'))return;
 clearTimeout(window.openingFallback);
 let completed=0,timeout;
 function advance(){
  const percent=Math.round(100*++completed/jobs.length);
  $('output',core).textContent=percent+'%';
  core.style.setProperty('--loaded',percent);
 }
 const ready=Promise.all(jobs.map(job=>job.then(advance,advance)));
 const deadline=new Promise(resolve=>{timeout=setTimeout(resolve,12000)});
 await Promise.race([ready,deadline]);
 clearTimeout(timeout);
 root.classList.remove('starting');
 root.classList.add('ready');
 screen.inert=true;
 document.dispatchEvent(new Event('site-ready'));
}
