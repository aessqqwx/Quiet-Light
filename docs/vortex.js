import * as T from 'three';
import {$,selection as photos,colors,clamp,smooth,root,loop,file,reduced} from './ui.js';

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
 uniform float alpha, haze, shine, hover,loaded;
 uniform sampler2D photo;
 uniform vec2 bounds;
 void main(){
   vec2 q=abs(vUV-.5)*bounds-bounds*.5+.068;
   float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.068;
   float aa=fwidth(d)*1.2;
   float edge=1.-smoothstep(-aa,aa,d);if(edge<.002) discard;
   vec3 n=normalize(vN),v=normalize(cameraPosition-vP);
   float facing=clamp(dot(n,v),0.,1.);
   vec3 c=gl_FrontFacing?mix(ink,texture2D(photo,vUV).rgb,loaded):ink*.58;
   c*=.84+.16*facing;
   float lam=max(0.,dot(n,normalize(core-vP)));
   c+=light*(smoothstep(-.037,0.,d)*.30+pow(1.-facing,3.)*.22)*(.35+lam);
   float g=vUV.x*.85+vUV.y*.4-shine;
   if(shine>-.4&&shine<1.6)c+=light*.20*exp(-60.*g*g);
   c+=hover*.035;
   gl_FragColor=vec4(mix(c,paper,haze),alpha*edge);
 }`;
const backdrop=`
 uniform vec2 size,center;
 uniform vec3 paper,accent;
 uniform float S,travel,opened,day,clock;
 void main(){
   vec2 uv=gl_FragCoord.xy/size;
   vec2 p=(gl_FragCoord.xy-center)/size.y;
   float r=length(p),a=atan(p.y,p.x);
   float vig=1.-smoothstep(.15,1.3,length((uv-.5)*vec2(size.x/size.y,1.)));
   float rays=pow((.5+.5*sin(9.*a+2.*S))*(.5+.5*sin(23.*a-3.*S+1.7)),3.)*exp(-2.4*r)*smoothstep(0.,.14,r);
   float rings=pow(1.-abs(fract(log(r+.001)*2.4-travel)-.5)*2.,22.)*smoothstep(.06,.35,r)*exp(-1.1*r);
   float halo=exp(-5.2*r),star=exp(-260.*r*r);
   vec3 tint=mix(vec3(1.,.96,.95),accent,.5);
   vec3 c;
   if(day<.5){
     c=paper*mix(.5,1.,vig)+tint*(halo*.26+rays*.15)+rings*.04+vec3(1.,.97,.96)*star*.72;
     c*=1.-opened*.6;
   }else{
     c=mix(paper*mix(.9,1.,vig),mix(vec3(1.),accent,.2),halo*.30)+rays*.09+star*.3-.025*rings;
     c=mix(c,vec3(.955,.95,.94),opened*.55);
   }
   float grain=fract(52.982*fract(dot(gl_FragCoord.xy+fract(clock)*79.,vec2(.06711056,.00583715))));
   gl_FragColor=vec4(c+(grain-.5)*mix(.04,.028,day),1.);
 }`;
const V=T.Vector3,worldUp=new V(0,1,0),N=photos.length;
const color=hex=>new T.Color(hex).convertLinearToSRGB();
const hues=colors.map(color);
const uniform=value=>({value});
const mod=(n,m)=>(n%m+m)%m;
const mix=(a,b,t)=>a+(b-a)*t;
const cubic=p=>p<.5?4*p**3:1-(-2*p+2)**3/2;
function context(stage){
 const canvas=document.createElement('canvas');
 const options={antialias:true,alpha:false,powerPreference:'high-performance'};
 const gl=canvas.getContext('webgl2',options);
 if(!gl)return;
 const renderer=new T.WebGLRenderer({canvas,context:gl,...options});
 renderer.outputColorSpace=T.LinearSRGBColorSpace;
 stage.append(canvas);return renderer
}

export function createVortex(stage,state,ui){
 const gallery=$('#gallery'),pin=$('.pin'),slot=$('.slot');
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(50,1,.05,120),ray=new T.Raycaster();
 let renderer;
 try{renderer=context(stage)}catch{}
 const gpu=!!renderer;
 const rig=document.createElement('div');rig.className='orbit';
 if(!gpu)stage.append(rig);
 gallery.classList.toggle('css-vortex',!gpu);
 if(gpu)renderer.domElement.addEventListener('webglcontextlost',()=>ui.unavailable(),{once:true});
 const core=new V(),point=new V(),look=new T.Vector2(),cursor=new T.Vector2();
 const paper=color('#0d0809'),light=color('#fff5f2'),accent=hues[0].clone();
 const u={size:uniform(new T.Vector2()),center:uniform(new T.Vector2()),paper:uniform(paper),
   accent:uniform(accent),S:uniform(0),travel:uniform(0),opened:uniform(0),day:uniform(0),clock:uniform(0)};
 if(gpu){
   const geo=new T.BufferGeometry();
   geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
   const bg=new T.Mesh(geo,new T.ShaderMaterial({uniforms:u,vertexShader:'void main(){gl_Position=vec4(position,1.);}',fragmentShader:backdrop,depthWrite:false,depthTest:false}));
   bg.frustumCulled=false;bg.renderOrder=-100;scene.add(bg)
 }
 function palette(){
   const day=root.dataset.theme==='light';
   paper.copy(color(day?'#f5f3f2':'#0d0809'));light.copy(color(day?'#ffffff':'#fff5f2'));
   u.day.value=+day;renderer?.setClearColor(paper);
 }
 palette();document.addEventListener('theme',palette);
 const cards=photos.map((p,j)=>{
   const ratio=p.w/p.h,w=Math.min(2.55,2.14*ratio),h=w/ratio;
   const photo=new T.Texture(),image=new Image();image.crossOrigin='anonymous';image.alt=p.alt;image.draggable=false;
   const uni={alpha:uniform(0),loaded:uniform(0),bounds:uniform(new T.Vector2(w,h)),curvature:uniform(.42),
     hover:uniform(0),shine:uniform(2),haze:uniform(0),ink:uniform(hues[j]),photo:uniform(photo),
     paper:uniform(paper),light:uniform(light),core:uniform(core)};
   const mesh=new T.Mesh(new T.PlaneGeometry(w,h,40,1),new T.ShaderMaterial({
     uniforms:uni,vertexShader:vertex,fragmentShader:fragment,transparent:true,side:T.DoubleSide,depthWrite:false
   }));
   mesh.userData.index=j;scene.add(mesh);
   const css=document.createElement('div');css.className='orbit-photo';
   if(!gpu){css.append(image);rig.append(css);css.style.backgroundColor=colors[j]}
   image.onload=()=>{
    if(gpu){
     photo.image=image;photo.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
     photo.minFilter=T.LinearMipmapLinearFilter;photo.needsUpdate=true
    }
    uni.loaded.value=1
   };
   image.src=file(p.id,'sm');
   return {mesh,uni,css,w,h,j,open:0,goal:0,from:0,start:0,sign:1,hover:0,shine:2}
 });
 // Keep only one high-resolution texture on the GPU. The dialog's image decoder
 // is shared with the static viewer and owns the source for that texture.
 const large=new T.Texture(),slotImage=$('img',slot);
 let currentPrint=-1;
 if(gpu)slotImage.addEventListener('load',()=>{
   const i=state.opened;
   if(i<0||state.flat||!slotImage.src.endsWith('/'+file(photos[i].id)))return;
   if(currentPrint>=0)cards[currentPrint].uni.photo.value=cards[currentPrint].preview;
   const c=cards[i];currentPrint=i;
   large.dispose();large.image=slotImage;large.needsUpdate=true;
   c.preview=c.uni.photo.value;c.uni.photo.value=large;c.uni.loaded.value=1
 });
 let W,H,focal,profile,slotRect,stageRect,disp=-5.5,warp=0,spin=0,time=0,opened=0,started=false;
 const right=new V(),up=new V(),n=new V(),basis=new T.Matrix4(),targetQ=new T.Quaternion(),roll=new T.Quaternion(),tilt=new T.Euler();
 const view=new T.Matrix4(),cameraSpace=new V(),axisZ=new V(0,0,1);
 function measure(){
   W=stage.clientWidth;H=stage.clientHeight;if(!W||!H)return;
   stageRect=stage.getBoundingClientRect();slotRect=slot.getBoundingClientRect();
   const aspect=W/H,tall=aspect<.85;
   // Leave the fixed navigation above the topmost print.
   profile=tall?[.65,-.95,2.45,.82,1.4,-6.4,.95,1.95,64]:[1.6,-.71,2.8,.8,1.35,-5.4,.86,2.75,50];
   if(aspect<.61){profile[0]=.66;profile[1]=-1.01;profile[2]=2.28;profile[5]=-6.35}
   if(H<630)profile[1]-=.28;
   camera.aspect=aspect;camera.fov=profile[8];camera.updateProjectionMatrix();focal=H/(2*Math.tan(camera.fov*Math.PI/360));
   core.set(profile[0],profile[1],profile[5]-12*profile[4]);
   if(gpu){
     renderer.setPixelRatio(Math.min(1.75,devicePixelRatio,Math.sqrt(2950000/(W*H))));renderer.setSize(W,H,false);
     renderer.getDrawingBufferSize(u.size.value)
   }else{
     rig.style.perspective=focal+'px';
     cards.forEach(({css,w,h})=>{css.style.width=w*235+'px';css.style.height=h*235+'px'})
   }
 }
 measure();
 function pick(){
   if(state.opened>=0||state.flat||!$('#index').inert)return -1;
   cursor.set(state.mouse.x,state.mouse.y);ray.setFromCamera(cursor,camera);
   const hits=ray.intersectObjects(cards.filter(c=>c.uni.alpha.value>.35).map(c=>c.mesh),false);
   return hits[0]?.object.userData.index??-1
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
 function paint(dt){
   if(!started){if(!state.visible||stage.getBoundingClientRect().top>innerHeight*.32)return;started=true;disp=state.target-5.5}
   if(!W||!H)return;
   const ease=k=>1-Math.exp(-k*dt);
   const old=disp;
   disp=mix(disp,state.target,ease(6));time+=dt;
   warp=mix(warp,clamp(Math.abs(disp-old)/dt*.32,0,1.3),ease(5));
   opened=mix(opened,+(state.opened>=0),ease(5));
   spin+=dt*.03*(1-opened*.7);
   const [ax,ay,r,step,dz,z0,lean,start]=profile;
   cursor.set(state.mouse.x,state.mouse.y);look.lerp(cursor,ease(3));
   camera.rotation.set(look.y*.035,-look.x*.05,0);camera.updateMatrixWorld();
   accent.lerp(hues[state.opened>=0?state.opened:mod(Math.round(disp),N)],ease(3));
   point.copy(core).project(camera);
   u.center.value.set((point.x+1)*u.size.value.x*.5,(point.y+1)*u.size.value.y*.5);
   u.S.value=spin*2+disp*.15;u.travel.value=disp*.5+time*.04;u.clock.value=time;u.opened.value=opened;
   if(!gpu){
     stage.style.setProperty('--core-x',((point.x+1)*50)+'%');stage.style.setProperty('--core-y',((1-point.y)*50)+'%');
     stage.style.setProperty('--tint',colors[clamp(Math.round(disp),0,N-1)])
   }
   for(const c of cards){
     const {j,mesh,uni,css,w,h}=c;
     let X=mod(j-disp,N);if(X>11.5)X-=N;
     const goal=+(j===state.opened);
     if(!goal&&j===currentPrint){
       uni.photo.value=c.preview;currentPrint=-1;large.dispose()
     }
     if(goal!==c.goal){c.from=c.open;c.goal=goal;c.start=time;if(goal)c.sign=Math.random()<.5?1:-1}
     const progress=clamp((time-c.start)/(goal?.95:.85));
     c.open=mix(c.from,goal,goal?cubic(progress):1-(1-progress)**4);
     const o=c.open,lit=state.over===j&&state.opened<0;
     if(lit&&!c.lit)c.shine=-.4;c.lit=lit;
     c.hover=mix(c.hover,+lit,ease(9));c.shine+=2.2*dt;
     const back=smooth(1.5,11,X),front=smooth(-.95,-.25,X)*(1-.9*back)*(1-smooth(9.5,11.3,X));
     const alpha=mix(front,1,o)*(1-opened*(1-o)*.6),haze=Math.min(1,back*.35*(1-o)+opened*(1-o)*.6);
     uni.alpha.value=alpha;mesh.visible=alpha>.002;
     if(!gpu)css.hidden=!mesh.visible;
     if(!mesh.visible)continue;
     // Keep the front print in its quadrant, even if the viewer stays for minutes.
     const a=start-X*step*(1-warp*.06)+Math.sin(spin*2)*.16;
     const crown=1-smooth(.6,2.4,Math.abs(X-1.6));
     const ca=Math.cos(a),sa=Math.sin(a),radius=r-.32*c.hover;
     const clearance=crown*clamp((W/H-.82)*3)*(H<690?1:.72);
     mesh.position.set(ax+radius*ca,ay+radius*sa-clearance,z0-X*dz*(1+warp*.2)+c.hover*.30);
     n.set(-ca,-sa,lean*(1+c.hover*.35)).normalize();
     up.copy(worldUp).addScaledVector(n,-n.y).normalize();right.crossVectors(up,n);
     mesh.quaternion.setFromRotationMatrix(basis.makeBasis(right,up,n));
     mesh.scale.setScalar(1+(c.hover*.035-.09*clearance)*(1-o));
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
     if(!gpu){
       cssProject(c,alpha,haze);
       const img=css.firstChild;
       if(goal&&img.dataset.large!=='1'){img.src=file(photos[j].id);img.dataset.large='1'}
     }
   }
   if(state.mouse.inside&&!state.dragging&&state.opened<0)ui.hover(pick());
   ui.trackFollow();ui.caption(disp);
   if(gpu)renderer.render(scene,camera)
 }
 const sync=loop(stage,paint,()=>!state.flat);
 return {sync,measure,pick}
}
