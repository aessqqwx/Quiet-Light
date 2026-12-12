import * as T from 'three';
import {RoomEnvironment} from './assets/vendor/RoomEnvironment.js';
import {$,$$,loop,clamp,smooth,reduced} from './ui.js';

const mix=(a,b,f)=>a+(b-a)*f;
const cells=[[0,1,2,3],[4,5,12,10,9],[5,6,13,12],[6,7,14,13],[12,13,14,11,10],[7,8,15,11,14]];
const coords=[[0,0],[1,0],[1,1],[0,1],[0,0],[.22,0],[.515,0],[.84,0],[1,0],[0,1],[.34,1],[.865,1],[.385,.72],[.48,.62],[.716,.49],[1,1]];
const moving=[5,6,7,10,11,12,13,14];
function vector(a,b){const x=b.x-a.x,y=b.y-a.y,d=Math.hypot(x,y)||1;return{x:x/d,y:y/d,d}}
function inset(points,pad){
 return points.map((b,i)=>{
   const a=vector(points[(i+points.length-1)%points.length],b),c=vector(b,points[(i+1)%points.length]);
   const f=pad/Math.max(.18,1+a.x*c.x+a.y*c.y);
   return {x:b.x-(a.y+c.y)*f,y:b.y+(a.x+c.x)*f}
 })
}
function round(points,r){
 return points.map((b,i)=>{
   const a=vector(b,points[(i+points.length-1)%points.length]),c=vector(b,points[(i+1)%points.length]);
   const l=Math.min(r,a.d*.32,c.d*.32);
   return [b.x+a.x*l,b.y+a.y*l,b.x,b.y,b.x+c.x*l,b.y+c.y*l]
 })
}
function path(points){
 return 'path("M'+points.map((a,i)=>(i?'L':'')+a[0].toFixed(1)+' '+a[1].toFixed(1)+'Q'+a.slice(2).map(v=>v.toFixed(1)).join(' ')).join('')+'Z")'
}
function outline(points,center){
 const shape=new T.Shape();
 points.forEach(([x,y,u,v,a,b],i)=>{
  if(i)shape.lineTo(x-center.x,center.y-y);else shape.moveTo(x-center.x,center.y-y);
  shape.quadraticCurveTo(u-center.x,center.y-v,a-center.x,center.y-b)
 });
 shape.closePath();return shape
}
function graphics(el){
 const canvas=document.createElement('canvas'),gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
 if(!gl)return;
 const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.setPixelRatio(Math.min(2,devicePixelRatio));
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,1,1,12000),group=new T.Group();
 scene.add(group);
 const env=new RoomEnvironment(),pmrem=new T.PMREMGenerator(renderer);
 scene.environment=pmrem.fromScene(env,.04).texture;scene.environmentIntensity=.42;
 env.dispose();pmrem.dispose();
 const key=new T.DirectionalLight(0xdfe7ff,1.8);key.position.set(-2,4,3);scene.add(key);
 const page=document.createElement('canvas'),map=new T.CanvasTexture(page);
 map.colorSpace=T.SRGBColorSpace;
 const face=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false});
 const glass=new T.MeshPhysicalMaterial({
   color:0x17171b,roughness:.36,clearcoat:.7,clearcoatRoughness:.12,specularIntensity:.7,
   iridescence:.55,iridescenceIOR:1.3,iridescenceThicknessRange:[250,650]
 });
 const spot={value:new T.Vector4()};
 glass.onBeforeCompile=shader=>{
   shader.uniforms.spot=spot;
   shader.fragmentShader='uniform vec4 spot;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',
    '#include <emissivemap_fragment>\n float qlR=distance(spot.xy,gl_FragCoord.xy)/spot.z;totalEmissiveRadiance+=vec3(.42,.37,.62)*.16*exp(-1.6*qlR*qlR)*spot.w;')
 };
 const meshList=cells.map((_,i)=>{
   const piece=new T.Group(),m=glass.clone();m.onBeforeCompile=glass.onBeforeCompile;
   const body=new T.Mesh(new T.BufferGeometry(),m),print=new T.Mesh(new T.BufferGeometry(),face);
   piece.add(body,print);group.add(piece);return {piece,body,print}
 });
 const ray=new T.Raycaster(),ndc=new T.Vector2();
 el.prepend(canvas);
 function printPage(W,H){
   const ratio=Math.max(1.5,Math.min(devicePixelRatio,2));
   page.width=Math.round(W*ratio);page.height=Math.round(H*ratio);
   const ctx=page.getContext('2d');ctx.scale(ratio,ratio);
   const source=$('#slab'),saved=source.style.transform;source.style.transform='none';
   const rect=source.getBoundingClientRect();
   const text=(node,style,x,y)=>{
     ctx.font=style.fontWeight+' '+style.fontSize+' Inter, sans-serif';ctx.fillStyle=style.color;
     ctx.letterSpacing=style.letterSpacing==='normal'?'0px':style.letterSpacing;
     ctx.textBaseline='middle';ctx.fillText(node,x,y)
   };
   const head=$('.slab-top',source),a=head.getBoundingClientRect(),badge=$('svg',head).getBoundingClientRect();
   ctx.strokeStyle='white';ctx.lineWidth=1;
   ctx.save();ctx.translate(badge.left-rect.left+badge.width/2,badge.top-rect.top+badge.height/2);
   for(let i=0;i<16;i++){ctx.beginPath();ctx.ellipse(0,-badge.width*.22,badge.width*.09,badge.width*.235,0,0,Math.PI*2);ctx.stroke();ctx.rotate(Math.PI/8)}
   ctx.restore();text('Quiet Light',getComputedStyle(head),badge.right-rect.left+10,a.height/2);
   for(const el of $$('.slab-top span[data-ru],h2 span[data-ru]',source)){
     const range=new Range(),word=el.firstChild,textStyle=getComputedStyle(el);
     if(!word?.length)continue;
     let start=0,prev;
     for(let i=0;i<=word.length;i++){
       let v;
       if(i<word.length){range.setStart(word,i);range.setEnd(word,i+1);v=range.getBoundingClientRect()}
       if(i===word.length||(prev&&v.top>prev.top+5)){
         const left=prev.left-rect.left,mid=prev.top-rect.top+prev.height*.5;
         text(word.data.slice(start,i),textStyle,left,mid);
         start=i;prev=null
       }
       if(!prev)prev=v
     }
   }
   source.style.transform=saved;map.needsUpdate=true
 }
 return {
   resize(w,h,f){renderer.setSize(w,h,false);camera.aspect=w/h;camera.position.z=f;camera.updateProjectionMatrix();printPage(w,h)},
   printPage,
   rebuild(i,poly,center,S,W,H){
    const {body,print}=meshList[i],shape=outline(poly,center);
    body.geometry.dispose();print.geometry.dispose();
    body.geometry=new T.ExtrudeGeometry(shape,{depth:13*S,bevelSize:2.6*S,bevelThickness:2.6*S,bevelSegments:3,curveSegments:4});
    body.position.z=-15.6*S;
    const geo=print.geometry=new T.ShapeGeometry(shape,4),p=geo.attributes.position;
    for(let k=0;k<p.count;k++)geo.attributes.uv.setXY(k,(center.x+p.getX(k))/W,1-(center.y-p.getY(k))/H);
    print.position.z=.2
   },
   position(i,x,y,z,rx,ry,rz,hover){
    const {piece,body}=meshList[i];piece.position.set(x,-y,z);piece.rotation.set(rx,ry,rz);
    body.material.iridescence=.55+.45*hover;body.material.envMapIntensity=1+.9*hover
   },
   draw(x,y,p,W,H,S,hover){
     group.rotation.set(x,y,0);
     const dpr=renderer.getPixelRatio();spot.value.set(p.x*dpr,(H-p.y)*dpr,300*S*dpr,hover);
     renderer.render(scene,camera);
     if(!p.inside)return -1;
     ndc.set(2*p.x/W-1,1-2*p.y/H);ray.setFromCamera(ndc,camera);
     const first=ray.intersectObjects(meshList.map(m=>m.body),false)[0];
     return first?meshList.findIndex(m=>m.body===first.object):-1
   }
 }
}
export function mountGlass(glass){
 const slab=$('#slab'),wrap=document.createElement('div');wrap.className='pieces';wrap.inert=true;wrap.setAttribute('aria-hidden','true');
 let gl;try{gl=graphics(glass)}catch{}
 if(!gl)glass.prepend(wrap);
 const p={x:0,y:0,inside:false},shards=cells.map((_,i)=>{
   const part={c:{x:0,y:0},lift:0,speed:0,flight:1,from:1,goal:0,delay:i*.03,age:0,
     tumble:(Math.random()>.5?1:-1)*(2+Math.random()*1.6),distance:420+Math.random()*380};
   if(!gl){
    const div=part.div=document.createElement('div');div.className='shard';
    const rim=part.rim=document.createElement('div');rim.className='rim';
    const print=part.print=slab.cloneNode(true);
    for(const n of [print,...$$('[id]',print)])n.removeAttribute('id');
    print.style.setProperty('--az',(110+i*34)+'deg');
    div.append(rim,print);wrap.append(div)
   }
   return part
 });
 let W,H,S,nav,D,elapsed=0,rx=0,ry=0,hover=0,last=-1,hit=-1;
 function setSize(){
   if(reduced.matches)return;
   W=glass.clientWidth;H=glass.clientHeight;S=Math.max(.56,W/1730);D=H/(2*Math.tan(Math.PI/12));nav=$('.slab-top').offsetHeight;
   glass.style.setProperty('--perspective',D+'px');
   gl?.resize(W,H,D);last=-1
 }
 function regenerate(){
   const landscape=W>=H,panel=H-nav-14;
   const points=coords.map(([u,v],i)=>{
    if(i<4)return {x:u*W,y:v*nav};
    if(moving.includes(i)){
     u+=.026*Math.sin(elapsed*.44+3*i);if(i>11)v+=.044*Math.sin(elapsed*.37+1.9*i)
    }
    if(!landscape)[u,v]=[v,u];
    const dx=u-p.x/W,dy=v-(p.y-nav-14)/panel,f=.16*clamp(1-Math.hypot(dx,dy)/.6)*hover;
    if(u!==0&&u!==1)u+=dx*f;
    if(v!==0&&v!==1)v+=dy*f;
    return {x:u*W,y:nav+14+v*panel}
   });
   cells.forEach((ids,i)=>{
    const part=shards[i],vertices=ids.map(n=>points[n]);
    if(!landscape&&i)vertices.reverse();
    part.c={x:vertices.reduce((a,b)=>a+b.x,0)/ids.length,y:vertices.reduce((a,b)=>a+b.y,0)/ids.length};
    const gap=(W<520?3.5:6)*S;
    if(gl)gl.rebuild(i,round(inset(vertices,gap+2.6*S),20*S),part.c,S,W,H);
    else{
      part.path=path(round(inset(vertices,gap),20*S));
      part.rim.style.clipPath=part.path;part.print.style.clipPath=path(round(inset(vertices,gap+(W<520?.85:1.5)),20*S));
      part.div.style.transformOrigin=part.c.x+'px '+part.c.y+'px'
    }
    part.verts=vertices
   })
 }
 function tilt(dt){
   const fx=p.inside?p.x/W*2-1:0,fy=p.inside?p.y/H*2-1:0,f=1-Math.exp(-dt/.30);
   rx=mix(rx,(-fy*5.5+.8)*Math.PI/180,f);ry=mix(ry,(fx*7-1.2)*Math.PI/180,f);hover=mix(hover,+p.inside,f);
   // A parent perspective projects DOM hit targets and glass through the same four corners.
   const pose='rotateX('+rx+'rad) rotateY('+ry+'rad)';
   wrap.style.transform=slab.style.transform=pose;
   if(!gl){
    const old=hit;hit=-1;
    if(p.inside)shards.forEach(({verts},i)=>{
      let inside=false;
      for(let j=0,k=verts.length-1;j<verts.length;k=j++){
       const a=verts[j],b=verts[k];
       if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside
      }
      if(inside)hit=i
    });
    if(old!==hit)shards.forEach((s,i)=>s.div.classList.toggle('lit',i===hit));
    wrap.style.setProperty('--x',p.x+'px');wrap.style.setProperty('--y',p.y+'px');
    wrap.style.setProperty('--energy',hover*.26)
   }
 }
 function render(dt){
   const away=glass.classList.contains('reading');
   elapsed+=dt;
   if(last<0||(!away&&elapsed-last>1/(gl?38:29))){regenerate();last=elapsed}
   tilt(dt);
   shards.forEach((s,i)=>{
     const lit=i===hit&&!away?1:0;
     s.speed+=(170*(lit-s.lift)-19*s.speed)*dt;s.lift+=s.speed*dt;
     if(s.goal!==+away){s.goal=+away;s.from=s.flight;s.age=0}
     s.age+=dt;
     const a=clamp((s.age-s.delay)/.72),k=a-1;
     s.flight=mix(s.from,s.goal,away?a*a*a:1+2.55*k*k*k+1.55*k*k);
     const fly=s.flight,turn=s.tumble*fly;
     const dx=s.c.x-W/2,dy=s.c.y-H/2;
     const x=dx*fly*1.95,y=(dy*2.7+H*.48)*fly+H*.94*fly*fly;
     const z=(s.lift*(i?50:32)+s.distance*fly)*S;
     const tx=clamp((p.y-s.c.y)/H,-.24,.24)*s.lift+turn*.75;
     const ty=clamp((p.x-s.c.x)/W,-.24,.24)*s.lift+turn;
     if(gl)gl.position(i,dx+x,dy+y,z,tx,ty,turn*.34,s.lift);
     else{
      s.div.style.transform='translate3d('+x+'px,'+y+'px,'+z+'px) rotateX('+tx+'rad) rotateY('+ty+'rad) rotateZ('+(-turn*.34)+'rad)';
      s.div.style.opacity=1-smooth(.6,1,fly);
     }
   });
   if(gl)hit=gl.draw(rx,ry,p,W,H,S,hover);
   if(away&&shards.every(s=>s.flight>=1))glass.classList.add('asleep')
 }
 function update(){
   glass.classList.toggle('enhanced',!reduced.matches);
   wrap.hidden=reduced.matches;
   if($('canvas',glass))$('canvas',glass).hidden=reduced.matches;
   if(reduced.matches)slab.style.transform='';
   else setSize()
 }
 glass.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse')return;const b=glass.getBoundingClientRect();p.x=e.clientX-b.left;p.y=e.clientY-b.top;p.inside=true
 });
 glass.addEventListener('pointerleave',()=>p.inside=false);
 new ResizeObserver(setSize).observe(glass);document.addEventListener('language',setSize);
 reduced.addEventListener('change',update);
 update();render(1/60);
 const sync=loop(glass,render,()=>!glass.classList.contains('asleep'));
 glass.addEventListener('readchange',()=>{glass.classList.remove('asleep');sync()})
}
