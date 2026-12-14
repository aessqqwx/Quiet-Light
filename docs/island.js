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
 let tilt=0,velocity=0,goal=0,heat=0;
 section.addEventListener('pointermove',e=>{
  if(e.pointerType==='touch'||reduced.matches)return;
  const box=island.getBoundingClientRect();
  const x=(e.clientX-box.left)/box.width-.5,y=(e.clientY-box.top)/box.height-.42;
  const near=clamp(1.25-Math.hypot(x,y)*2.1);
  goal=clamp(x*18,-4,4)*near;
  velocity+=clamp(e.movementX,-25,25)*near*.21;
  heat=near;
 });
 section.addEventListener('pointerleave',()=>{goal=0;heat=0});
 loop(section,(dt,time)=>{
  velocity+=((goal-tilt)*54-velocity*7)*dt;
  tilt+=dt*velocity;
  const flicker=.056*Math.sin(7*time)+.034*Math.cos(17*time)+.021*Math.sin(32*time);
  lamp.style.rotate=tilt.toFixed(3)+'deg';
  lamp.style.setProperty('--fire',(.84+heat*.26+flicker*(1+heat)).toFixed(3));
 });
 function configure(){
  flight?.revert();flight=null;
  lamp.style.removeProperty('rotate');
  lamp.style.removeProperty('--fire');
  if(reduced.matches||!gsap||!ScrollTrigger)return;
  const remote=$('.isle-far',scene),near=$('.isle-near',scene),frond=$('.frond',scene);
  // Only the entrance is tied to scroll. The entire composition is already
  // settled before the footer reaches the viewport.
  flight=gsap.timeline({defaults:{ease:'power2.out'},scrollTrigger:{
   trigger:section,start:'top 78%',end:'top 14%',scrub:.42,invalidateOnRefresh:true
  }});
  flight.fromTo(island,{yPercent:34,scale:.63,filter:'blur(23px)'},{yPercent:0,scale:1,filter:'blur(0px)',duration:1},0)
   .fromTo(remote,{x:'20vw',y:'24svh',scale:.35,filter:'blur(24px)'},{x:0,y:0,scale:1,filter:'blur(1.6px) brightness(.77)',duration:.85},0)
   .fromTo(near,{x:'-30vw',y:'14svh',scale:.48},{x:0,y:0,scale:1,duration:.85},.09)
   .fromTo(frond,{x:'-24vw',y:'36svh',rotate:19},{x:0,y:0,rotate:0,duration:.9},.1);
 }
 reduced.addEventListener('change',configure);
 configure();
}
