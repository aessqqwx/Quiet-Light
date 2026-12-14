import * as T from 'three';
import {passage} from './motion.js';
import {$,selection as photos,colors,clamp,smooth,root,loop,file,previewImage} from './ui.js';

const vertex=`
 varying vec2 vUV;
 varying vec3 vN, vP;
 uniform float curvature;
 void main(){
   vec3 p=position;
   float a=position.x*curvature;
   if(curvature>.0001){
     p.x=sin(a)/curvature;
     p.z=(1.-cos(a))/curvature;
   }
   vec4 world=modelMatrix*vec4(p,1.);
   vN=normalize(mat3(modelMatrix)*vec3(-sin(a),0.,cos(a)));
   vP=world.xyz; vUV=uv;
   gl_Position=projectionMatrix*viewMatrix*world;
 }`;
const fragment=`
 varying vec2 vUV;
 varying vec3 vN, vP;
 uniform vec3 ink, paper,light,core;
 uniform float alpha, haze, shine, hover,loaded,scatter;
 uniform sampler2D photo;
 uniform vec2 bounds;
 void main(){
   vec2 q=abs(vUV-.5)*bounds-bounds*.5+.068;
   float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.068;
   float aa=fwidth(d)*1.2;
   float edge=1.-smoothstep(-aa,aa,d);if(edge<.002) discard;
   vec3 n=normalize(vN),v=normalize(cameraPosition-vP);
   float facing=clamp(dot(n,v),0.,1.);
   vec3 c=gl_FrontFacing?mix(ink,texture2D(photo,vUV,scatter).rgb,loaded):ink*.58;
   c*=.84+.16*facing;
   float lam=max(0.,dot(n,normalize(core-vP)));
   c+=light*(smoothstep(-.037,0.,d)*.30+pow(1.-facing,3.)*.22)*(.35+lam);
   float g=vUV.x*.85+vUV.y*.4-shine;
   if(shine>-.4&&shine<1.6)c+=light*.20*exp(-60.*g*g);
   c+=hover*.035;
   gl_FragColor=vec4(mix(c,paper,haze),alpha*edge);
 }`;
const V=T.Vector3,worldUp=new V(0,1,0),N=photos.length;
const color=hex=>new T.Color(hex).convertLinearToSRGB();
const hues=colors.map(color);
const uniform=value=>({value});
const mod=(n,m)=>(n%m+m)%m;
const mix=(a,b,t)=>a+(b-a)*t;
const cubic=p=>p<.5?4*p**3:1-(-2*p+2)**3/2;
const touch=matchMedia('(pointer:coarse)').matches;
function context(stage){
 const canvas=document.createElement('canvas');
 // The shader already smooths the card outlines. Avoid a multisample
 // framebuffer on high-density phones, especially alongside the film.
 const options={antialias:!touch||devicePixelRatio<1.5,alpha:true,powerPreference:touch?'default':'high-performance'};
 const gl=canvas.getContext('webgl2',options);
 if(!gl)return;
 const renderer=new T.WebGLRenderer({canvas,context:gl,...options});
 renderer.outputColorSpace=T.LinearSRGBColorSpace;
 stage.append(canvas);return renderer
}

export function createVortex(stage,state,ui){
 const gallery=$('#gallery'),pin=$('.pin'),slot=$('.slot'),controls=$('.controls');
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(50,1,.05,120),ray=new T.Raycaster();
 const local=new T.Ray(),inverse=new T.Matrix4(),hit=new V();
 let renderer;
 try{renderer=context(stage)}catch{}
 const gpu=!!renderer;
 const anisotropy=gpu?Math.min(touch?2:8,renderer.capabilities.getMaxAnisotropy()):1;
 const rig=document.createElement('div');rig.className='orbit';
 if(!gpu)stage.append(rig);
 gallery.classList.toggle('css-vortex',!gpu);
 if(gpu)renderer.domElement.addEventListener('webglcontextlost',()=>ui.unavailable(),{once:true});
 const core=new V(),look=new T.Vector2(),cursor=new T.Vector2();
 const paper=color('#070605'),light=color('#fff0dd');
 function palette(){
   const day=root.dataset.theme==='light';
   paper.copy(color(day?'#f8f3ec':'#070605'));light.copy(color(day?'#ffffff':'#fff0dd'));
   renderer?.setClearColor(0,0);
 }
 palette();document.addEventListener('theme',palette);
 const cards=photos.map((p,j)=>{
   const ratio=p.w/p.h,w=Math.min(2.55,2.14*ratio),h=w/ratio;
   const photo=new T.Texture(),image=previewImage(p);
   const uni={scatter:uniform(0),alpha:uniform(0),loaded:uniform(0),bounds:uniform(new T.Vector2(w,h)),curvature:uniform(.42),
     hover:uniform(0),shine:uniform(2),haze:uniform(0),ink:uniform(hues[j]),photo:uniform(photo),
     paper:uniform(paper),light:uniform(light),core:uniform(core)};
   const mesh=new T.Mesh(new T.PlaneGeometry(w,h,touch?28:40,1),new T.ShaderMaterial({
     uniforms:uni,vertexShader:vertex,fragmentShader:fragment,transparent:true,side:T.DoubleSide,depthWrite:false,forceSinglePass:true
   }));
   mesh.userData.index=j;scene.add(mesh);
   const css=document.createElement('div');css.className='orbit-photo';
   if(!gpu){css.append(image);rig.append(css);css.style.backgroundColor=colors[j]}
   function upload(){
    if(gpu){
     photo.image=image;photo.anisotropy=anisotropy;
     photo.minFilter=T.LinearMipmapLinearFilter;photo.needsUpdate=true
    }
    uni.loaded.value=1
   }
   if(image.naturalWidth)upload();
   else image.addEventListener('load',upload,{once:true});
   return {mesh,uni,css,w,h,j,open:0,goal:0,from:0,start:0,sign:1,hover:0,shine:2}
 });
 // Keep only one high-resolution texture on the GPU. The dialog's image decoder
 // is shared with the static viewer and owns the source for that texture.
 const large=new T.Texture(),slotImage=$('img',slot);
 let currentPrint=-1;
 function releasePrint(){
   if(currentPrint<0)return;
   const card=cards[currentPrint];
   if(gpu){card.uni.photo.value=card.preview;large.dispose()}
   else card.css.firstChild.src=file(photos[currentPrint].id,'sm');
   currentPrint=-1
 }
 slotImage.addEventListener('load',()=>{
   const i=state.opened;
   if(i<0||state.flat||!slotImage.src.endsWith('/'+file(photos[i].id)))return;
   releasePrint();
   const c=cards[i];currentPrint=i;
   if(!gpu){c.css.firstChild.src=slotImage.src;return}
   large.image=slotImage;large.needsUpdate=true;
   c.preview=c.uni.photo.value;c.uni.photo.value=large;c.uni.loaded.value=1
 });
 let W,H,focal,profile,slotRect,stageRect,lift=0,disp=-5.5,warp=0,spin=0,time=0,opened=0,started=false;
 const right=new V(),up=new V(),n=new V(),basis=new T.Matrix4(),targetQ=new T.Quaternion(),roll=new T.Quaternion(),tilt=new T.Euler();
 const view=new T.Matrix4(),cameraSpace=new V(),axisZ=new V(0,0,1);
 function measure(){
   const oldW=W,oldH=H;
   W=stage.clientWidth;H=stage.clientHeight;if(!W||!H)return;
   stageRect=stage.getBoundingClientRect();slotRect=slot.getBoundingClientRect();
   if(W===oldW&&H===oldH)return;
   const aspect=W/H,tall=aspect<.85;
   // Leave the fixed navigation above the topmost print.
   profile=tall?[.65,-.95,2.45,.82,1.4,-6.4,.95,1.95,64]:[1.6,-.71,2.8,.8,1.35,-5.4,.86,2.75,50];
   if(aspect<.61){profile[0]=.66;profile[1]=-1.01;profile[2]=2.28;profile[5]=-6.35}
   if(!tall&&H<630)profile[1]-=.28;
   // Reserve the space actually taken by the swipe controls and safe area.
   // Lift all depths equally and ease the field of view out on short phones.
   const reserve=tall?clamp(.795-controls.offsetTop/H,0,.19):0;
   lift=Math.min(.076,reserve*.72)*H;
   const fit=1-Math.max(0,reserve-.05)*1.12;
   camera.aspect=aspect;camera.fov=2*Math.atan(Math.tan(profile[8]*Math.PI/360)/fit)*180/Math.PI;
   camera.updateProjectionMatrix();focal=H/(2*Math.tan(camera.fov*Math.PI/360));
   core.set(profile[0],profile[1],profile[5]-12*profile[4]);
   if(gpu){
     renderer.setDrawingBufferSize(W,H,Math.min(touch?1.5:1.75,devicePixelRatio,Math.sqrt((touch?1100000:2950000)/(W*H))));
   }else{
     rig.style.perspective=focal+'px';
     cards.forEach(({css,w,h})=>{css.style.width=w*235+'px';css.style.height=h*235+'px'})
   }
 }
 measure();
 function pick(){
   if(state.opened>=0||state.flat||passage.position>.025)return -1;
   cursor.set(state.mouse.x,state.mouse.y);ray.setFromCamera(cursor,camera);
   // The GPU bends the geometry after Three's usual hit test. Test the same
   // cylindrical arc locally so a tap on a curled corner opens that print.
   let index=-1,order=-Infinity;
   for(const {mesh,uni,css,w,h,j} of cards){
     const z=gpu?mesh.renderOrder:+css.style.zIndex;
     if(!mesh.visible||uni.alpha.value<=.35||z<=order)continue;
     local.copy(ray.ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
     const {origin:p,direction:d}=local,k=gpu?uni.curvature.value:0;
     if(k>.0001){
       const r=1/k,a=d.x*d.x+d.z*d.z,b=p.x*d.x+(p.z-r)*d.z;
       const discriminant=b*b-a*(p.x*p.x+(p.z-r)**2-r*r);
       if(a<1e-8||discriminant<0)continue;
       const root=Math.sqrt(discriminant);
       let found=false;
       for(const side of [-1,1]){
         const t=(side*root-b)/a;
         if(t<0)continue;
         local.at(t,hit);
         if(Math.abs(Math.atan2(hit.x,r-hit.z))*r<=w*.5&&Math.abs(hit.y)<=h*.5){
           found=true;break
         }
       }
       if(!found)continue;
     }else{
       if(Math.abs(d.z)<1e-8||p.z*d.z>0)continue;
       local.at(-p.z/d.z,hit);
       if(Math.abs(hit.x)>w*.5||Math.abs(hit.y)>h*.5)continue;
     }
     index=j;order=z
   }
   return index
 }
 function cssProject(c,alpha,haze){
   const {mesh,css}=c;
   view.multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld);
   const e=view.elements,f=focal/235;
   // Camera space uses up-positive Y. CSS has its eye at z=perspective.
   css.style.transform='translate(-50%,-50%) matrix3d('+[
    e[0]*f,-e[1]*f,e[2]*f,0,-e[4]*f,e[5]*f,-e[6]*f,0,e[8],-e[9],e[10],0,
    e[12]*focal,-e[13]*focal,(1+e[14])*focal,1].join(',')+')';
   css.style.zIndex=c.open>.02?String(2000+Math.round(c.open*500)):String(Math.round(1800+e[14]*55));
   css.style.opacity=alpha*(1-haze);css.classList.toggle('lit',c.j===state.over)
 }
 let accumulated=0,lastTravel=0;
 function paint(dt){
   if(!W||!H)return;
   const travel=Math.max(passage.position,passage.assembly*smooth(.26,.45,passage.position));
   if(travel>=.82){
     // Sticky elements still intersect the viewport under the camera.
     // Resume on the last print when scrolling back from further below.
     if(lastTravel<.82){
       if(gpu)renderer.clear();else rig.hidden=true;
       disp=N-1;warp=0;started=true;ui.hover(-1);ui.caption(disp)
     }
     lastTravel=travel;return
   }
   if(!gpu&&lastTravel>=.82)rig.hidden=false;
   const enter=smooth(.82,.09,pin.getBoundingClientRect().top/innerHeight);
   const target=state.target-4.8*(1-enter);
   if(!started){started=true;disp=target-1.6*enter}
   // Maintain full refresh for scroll, touch, opening and the exit burst.
   // Only the barely perceptible idle orbit needs fewer frames.
   accumulated+=dt;
   if(touch&&Math.abs(target-disp)<.001&&warp<.005&&opened<.001&&state.opened<0&&
       !state.dragging&&!state.mouse.inside&&lastTravel===travel&&accumulated<1/30-.001)return;
   dt=accumulated;accumulated=0;lastTravel=travel;
   const ease=k=>1-Math.exp(-k*dt);
   const old=disp;
   time+=dt;disp=mix(disp,target,ease(enter<1?9:7));
   warp=mix(warp,clamp(Math.abs(disp-old)/dt*.32,0,1.3),ease(5));
   opened=mix(opened,+(state.opened>=0),ease(5));
   spin+=dt*.055*(1-opened*.7);
   const [ax,ay,r,step,dz,z0,lean,start]=profile;
   const narrow=clamp((.69-W/H)/.25);
   if(state.mouse.inside)cursor.set(state.mouse.x,state.mouse.y);else cursor.set(0,0);
   look.lerp(cursor,ease(3));
   camera.rotation.set(look.y*.035,-look.x*.05*(1-.65*narrow),0);camera.updateMatrixWorld();
   for(const c of cards){
     const {j,mesh,uni,css,w,h}=c;
     let X=mod(j-disp,N);if(X>11.5)X-=N;
     const goal=+(j===state.opened);
     if(!goal&&j===currentPrint)releasePrint();
     if(goal!==c.goal){c.from=c.open;c.goal=goal;c.start=time;if(goal)c.sign=Math.random()<.5?1:-1}
     const progress=clamp((time-c.start)/(goal?.95:.85));
     c.open=mix(c.from,goal,goal?cubic(progress):1-(1-progress)**4);
     const o=c.open,lit=state.over===j&&state.opened<0;
     if(lit&&!c.lit)c.shine=-.4;c.lit=lit;
     c.hover=mix(c.hover,+lit,ease(9));c.shine+=2.2*dt;
     const back=smooth(1.5,11,X),front=smooth(-.95,-.25,X)*(1-.9*back)*(1-smooth(9.5,11.3,X));
     // Each print has a repeatable launch vector, even on reverse scroll.
     const delay=clamp(X/10)*.17+(j%3)*.016;
     const turn=smooth(delay,.61+delay,travel)*(1-o);
     const alpha=mix(front,1,o)*(1-opened*(1-o)*.6),haze=Math.min(1,back*.35*(1-o)+opened*(1-o)*.6);
     uni.scatter.value=5.1*smooth(.03,.78,turn);
     if(!gpu)css.style.filter=turn>0?'blur('+(turn*13)+'px)':'none';
     uni.alpha.value=alpha;mesh.visible=alpha>.002;
     if(!gpu)css.hidden=!mesh.visible;
     if(!mesh.visible)continue;
     // Keep the front print in its quadrant, even if the viewer stays for minutes.
     const a=start-X*step*(1-warp*.06)+Math.sin(spin*2)*(.16-.09*narrow);
     const crown=1-smooth(.6,2.4,Math.abs(X-1.6));
     const ca=Math.cos(a),sa=Math.sin(a),radius=r-.32*c.hover;
     const clearance=crown*clamp((W/H-.82)*3)*(H<690?1:.72);
     // Reduce the horizontal footprint, preserving each print’s aspect ratio.
     const x=ax+radius*ca;
     const squeeze=1-narrow*(x>0?.48:.31);
     mesh.position.set(x*squeeze,ay+radius*sa-clearance,z0-X*dz*(1+warp*.2)+c.hover*.30);
     mesh.position.y-=lift*mesh.position.z/focal;
     n.set(-ca,-sa,lean*(1+c.hover*.35)).normalize();
     up.copy(worldUp).addScaledVector(n,-n.y).normalize();right.crossVectors(up,n);
     mesh.quaternion.setFromRotationMatrix(basis.makeBasis(right,up,n));
     mesh.scale.setScalar(1+(c.hover*.035-.09*clearance-narrow*(.105+.065*smooth(.25,1.5,X)))*(1-o));
     if(turn>0){
       const {x,y,z}=mesh.position;
       const side=j%2?1:-1;
       const angle=Math.atan2(y,x)+side*(.21+.085*(j%5));
       const arc=Math.sin(turn*Math.PI),rush=turn*(.69+.31*turn);
       const depth=-z+turn*(j%3===0?2.3:-1.4)-arc*1.25;
       const dx=(W*.83/focal*depth+3)*Math.cos(angle);
       const dy=(H*.83/focal*depth+3)*Math.sin(angle);
       mesh.position.set(mix(x,dx,rush)+side*arc*.44,mix(y,dy,rush)+arc*.39,-depth);
       mesh.quaternion.premultiply(roll.setFromAxisAngle(axisZ,side*turn*(.55+.25*(j%5))));
       mesh.rotateY(side*turn*.93);
       mesh.scale.multiplyScalar(1+arc*.31);
     }
     if(o>0){
       const F=Math.max(40,Math.min(slotRect.width,slotRect.height*w/h)),D=w*focal/F;
       cameraSpace.set((slotRect.left-stageRect.left+slotRect.width/2-W/2)*D/focal,
        (H/2-(slotRect.top-stageRect.top+slotRect.height/2))*D/focal,-D).applyMatrix4(camera.matrixWorld);
       mesh.position.lerp(cameraSpace,o);mesh.position.z+=Math.sin(Math.PI*o)*.7;
       targetQ.setFromEuler(tilt.set(look.y*.10,-look.x*.14,0)).premultiply(camera.quaternion);
       mesh.quaternion.slerp(targetQ,o).multiply(roll.setFromAxisAngle(axisZ,Math.sin(Math.PI*o)*.22*c.sign))
     }
     mesh.updateMatrixWorld();
     mesh.renderOrder=o>.02?100+o:-X;mesh.material.depthTest=o<=.02;
     uni.haze.value=haze;uni.hover.value=c.hover;uni.shine.value=c.shine;
     uni.curvature.value=.42*(1+warp*.9)*(1-c.hover*.25)*(1-smooth(.12,.85,o));
     if(!gpu)cssProject(c,alpha,haze);
   }
   if(state.mouse.inside&&!state.dragging&&state.opened<0)ui.hover(pick());
   ui.trackFollow();ui.caption(disp);
   if(gpu)renderer.render(scene,camera)
 }
 const sync=loop(stage,paint,()=>{
   if(state.flat)releasePrint();
   return !state.flat
 });
 return {sync,measure,pick}
}
