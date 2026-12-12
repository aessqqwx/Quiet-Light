import {$,$$,root,clamp,smooth,reduced,slow,lite,save,lazy,inView,t} from './ui.js';

const garden=$('.scenery'),cover=$('.cover'),copy=$('.hero-copy'),ton=$('.ton'),edge=$('.edge');
const pointer={x:0,y:0,overHero:false},fine=matchMedia('(hover:hover) and (pointer:fine)');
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
cover.onpointermove=e=>{
 pointer.x=2*e.clientX/cover.clientWidth-1;pointer.y=1-2*e.clientY/cover.clientHeight;pointer.overHero=true;
};
cover.onpointerleave=()=>{pointer.x=pointer.y=0;pointer.overHero=false};
function scene(on){
 if(on!==ton.hasAttribute('data-scene-off'))return;
 ton.toggleAttribute('data-scene-off',!on);ton.dispatchEvent(new Event('scenevisibility'))
}
let active=true,scheduled=false,tonReady=false;
function render(){
 scheduled=false;
 const p=state.progress=reduced.matches?0:clamp(scrollY/Math.max(1,$('#top').offsetHeight-cover.offsetHeight));
 const exit=smooth(.03,.46,p),pan=smooth(.1,.74,p);
 copy.style.transform='translateY('+(-60*exit)+'px) scale('+(1+.14*exit)+')';
 copy.style.opacity=1-exit;copy.inert=exit>.92;edge.style.opacity=1-exit;edge.inert=exit>.92;
 garden.style.transform='scale('+(1+.64*pan)+')';garden.style.opacity=1-pan;
 ton.style.opacity=smooth(.19,.62,p)*(1-smooth(.8,1,p)*.25);
 ton.style.transform='scale('+(.62+1.12*smooth(.28,1,p))+') rotate('+(12*p-9)+'deg)';
 const live=active&&p>.12&&!reduced.matches;
 if(live&&!tonReady){
   tonReady=true;
   import('./ton-scene.js').then(m=>m.mountTon(ton,reduced,fine,pointer)).catch(()=>{tonReady=false});
 }
 scene(live)
}
function queue(){if(!scheduled&&active){requestAnimationFrame(render);scheduled=true}}
addEventListener('scroll',queue,{passive:true});addEventListener('resize',queue);reduced.addEventListener('change',render);
inView(cover,v=>{active=v;render()});
lazy(cover,async()=>{const {gardenScene}=await import('./atmosphere.js');await gardenScene(garden,state)},'0px');
render();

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

// Decode only the cover and its type before starting the stagger.
const start=performance.now(),core=$('.load-core');
let complete=0;
function advance(){complete++;const pct=complete*25;$('output',core).textContent=pct+'%';$('i',core).style.transform='scaleX('+pct/100+')'}
const gate=()=>new Promise(resolve=>setTimeout(resolve,reduced.matches||location.hash?0:Math.max(0,830-performance.now()+start)));
Promise.all([document.fonts.load('425 100px Inter'),document.fonts.load('italic 110px Instrument'),$('#arbor').decode(),gate()].map(job=>job.then(advance,advance))).then(()=>{
 setTimeout(()=>{root.classList.remove('starting');root.classList.add('ready');$('#preloader').inert=true},reduced.matches?0:145)
});
