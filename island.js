import {$,$$,inView,reduced,loop,clamp} from './ui.js';

export function mountIsland(){
 const section=$('#join'),scene=$('.island',section);
 const images=$$('img',scene),island=$('.lantern',scene),lamp=$('.lamp-pivot',scene);
 const {gsap,ScrollTrigger}=window;
 let flight;
 const observer=inView(section,visible=>{
  if(!visible)return;
  observer.disconnect();
  for(const image of images){
   image.loading='eager';
   image.decode().catch(()=>{image.hidden=true});
  }
 },Math.ceil(innerHeight*2.5)+'px 0px');

 // A damped hinge at the base of the lantern. Moving past the flame gives
 // the metal a gentle impulse without tilting the ground under it.
 let tilt=0,velocity=0,goal=0,heat=0,intensity=0,lastLight=0;
 function respond(e){
  if(reduced.matches||!e.isPrimary||e.target.closest('a'))return;
  const box=island.getBoundingClientRect();
  const x=(e.clientX-box.left)/box.width-.5,y=(e.clientY-box.top)/box.height-.42;
  const near=clamp(1.25-Math.hypot(x,y)*2.1);
  goal=clamp(x*18,-4,4)*near;
  const impulse=e.type==='pointerdown'?(x<0?-24:24):clamp(e.movementX||0,-25,25)*.21;
  velocity=clamp(velocity+impulse*near,-34,34);
  if(e.type==='pointerdown')intensity=near;
  heat=near;
 }
 function release(){goal=0;heat=0}
 // Give a short tap its own impulse without taking control of a touch scroll.
 section.addEventListener('pointermove',respond,{passive:true});
 section.addEventListener('pointerdown',respond,{passive:true});
 section.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')release()});
 section.addEventListener('pointercancel',release);
 section.addEventListener('pointerleave',release);
 loop(section,(dt,time)=>{
  if(Math.abs(velocity)+Math.abs(goal-tilt)>.002){
   velocity+=((goal-tilt)*54-velocity*7)*dt;
   tilt+=dt*velocity;
   lamp.style.rotate=tilt.toFixed(3)+'deg';
  }
  intensity+=(heat-intensity)*(1-Math.exp(-7*dt));
  // Only the small halo needs to change when the lamp is at rest.
  if(time-lastLight<1/26)return;
  lastLight=time;
  const flicker=.056*Math.sin(7*time)+.034*Math.cos(17*time)+.021*Math.sin(32*time);
  lamp.style.setProperty('--fire',(.68+intensity*.15+flicker*(1+intensity*.5)).toFixed(3));
 });
 function configure(){
  flight?.revert();flight=null;
  tilt=velocity=goal=heat=intensity=lastLight=0;
  lamp.style.removeProperty('rotate');
  lamp.style.removeProperty('--fire');
  if(reduced.matches||!gsap||!ScrollTrigger)return;
  const remote=$('.isle-far',scene),near=$('.isle-near',scene),frond=$('.frond',scene);
  // Only the entrance is tied to scroll. The entire composition is already
  // settled before the footer reaches the viewport.
  flight=gsap.timeline({defaults:{ease:'power2.out'},scrollTrigger:{
   trigger:section,start:'top 78%',end:'top 14%',scrub:.42,invalidateOnRefresh:true
  }});
  flight.fromTo(island,{yPercent:34,scale:.63},{yPercent:0,scale:1,duration:1},0)
   .fromTo(island,{filter:()=> 'blur('+Math.min(23,innerWidth*.032)+'px)'},{filter:'blur(0px)',clearProps:'filter',duration:.72},0)
   .fromTo(remote,{x:'20vw',y:'24svh',scale:.35,filter:'blur(24px) brightness(.77)'},{x:0,y:0,scale:1,filter:'blur(1.6px) brightness(.77)',duration:.85},0)
   .fromTo(near,{x:'-30vw',y:'14svh',scale:.48},{x:0,y:0,scale:1,duration:.85},.09)
   .fromTo(frond,{x:'-24vw',y:'36svh',rotate:19},{x:0,y:0,rotate:0,duration:.9},.1);
 }
 reduced.addEventListener('change',configure);
 configure();
}
