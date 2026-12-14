import {$,clamp,smooth,reduced,loop} from './ui.js';
const touch=matchMedia('(pointer:coarse)').matches;

// Sample the cover in camera space. Each lit sample has its own depth,
// direction and radius, so the points can leave the background entirely.
function canopy(canvas,image,state){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'low-power'});
 if(!gl)return null;
 const vert='#version 300 es\n'+[
  'precision highp float;',
  'uniform vec2 viewport,mouse; uniform float clock,spread,hover,travel;',
  'out vec2 uv;out float light;out float shine;',
  'float hash(float n){return fract(sin(n*37.123)*15543.135);}',
  'void main(){',
  'float id=float(gl_VertexID); vec2 grid=ceil(viewport/4.0);',
  'vec2 q=vec2(mod(id,grid.x),floor(id/grid.x));uv=(q+0.5)/grid;',
  'float seed=hash(id),depth=0.16+0.83*hash(id+7.13);',
  'vec2 v=uv*2.-1.;vec2 aspect=vec2(viewport.x/viewport.y,1.);',
  'vec2 delta=(v-mouse)*aspect;float r=length(delta);',
  'float field=exp(-r*r*19.)*hover;light=field;',
  'v+=delta*(.2*field)/aspect;',
  'float b=smoothstep(0.,1.,spread);',
  'vec3 base=vec3(v*depth,depth);',
  'float a=6.28318*seed+clock*.019;',
  'vec3 scatter=vec3(vec2(cos(a),sin(a))*(.06+1.36*hash(id+42.37)),.32+hash(id+40.));',
  'scatter.xy-=mouse*.055;scatter.y+=.04*sin(clock*.76+seed*22.);',
  'vec3 p=mix(base,scatter,b);p.z-=travel*.094;',
  'shine=hash(id+25.156);',
  'gl_Position=vec4(p.xy,0.,p.z);',
  'gl_PointSize=mix(5.45,2.+shine*shine*23.,b)/max(.4,p.z/depth);',
  '}'
 ].join('\n');
 const frag='#version 300 es\n'+[
  'precision highp float;',
  'uniform sampler2D arbor;uniform float spread;in vec2 uv;in float light;in float shine;out vec4 color;',
  'void main(){',
  'vec3 sampleColor=texture(arbor,uv).rgb;',
  'float peak=max(max(sampleColor.r,sampleColor.g),sampleColor.b);',
  'vec2 d=(gl_PointCoord-.5)*2.;float sq=dot(d,d);',
  'float b=smoothstep(.0,.8,spread);',
  'float falloff=exp(-sq*6.)*.42+exp(-sq*34.)+exp(-sq*2.15)*.055;',
  'float density=smoothstep(.905,.998,shine)*smoothstep(.085,.45,peak);',
  'vec3 col=mix(sampleColor*(.5+light),mix(sampleColor,vec3(1.,.72,.47),.27*shine)*density*2.5,b);',
  'color=vec4(col*falloff*min(1.,spread*7.),1.);',
  '}'
 ].join('\n');
 const prog=gl.createProgram();
 for(const [type,src] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
  const shader=gl.createShader(type);gl.shaderSource(shader,src);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
  gl.attachShader(prog,shader);gl.deleteShader(shader)
 }
 gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))return null;
 gl.useProgram(prog);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
 const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
 gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
 gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 const U={};for(const k of ['mouse','clock','spread','hover','travel','viewport'])U[k]=gl.getUniformLocation(prog,k);
 return (time,b,x,y,hover)=>{
  const {width:w,height:h}=canvas;
  gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT);
  if(b<.001)return;
  gl.uniform2f(U.viewport,w,h);gl.uniform2f(U.mouse,x,y);
  gl.uniform1f(U.clock,time);gl.uniform1f(U.spread,b);gl.uniform1f(U.hover,hover);gl.uniform1f(U.travel,state.progress);
  gl.drawArrays(gl.POINTS,0,Math.ceil(w/4)*Math.ceil(h/4))
 }
}

// Render a small bank of back-lit petals once. Each sprite includes its
// depth-of-field blur, so a moving petal only costs a drawImage.
function sprite(dark,light,softness){
 const image=document.createElement('canvas');image.width=image.height=112;
 const c=image.getContext('2d');c.translate(56,56);
 const fill=c.createLinearGradient(-24,18,8,-28);
 fill.addColorStop(0,dark);fill.addColorStop(.79,light);fill.addColorStop(1,'#ffe9b8');
 c.fillStyle=fill;c.beginPath();c.moveTo(0,30);
 c.bezierCurveTo(-31,-1,-17,-34,-2.5,-28);c.lineTo(0,-24);c.lineTo(2.5,-28);
 c.bezierCurveTo(22,-30,29,2,0,30);c.fill();
 c.strokeStyle='#ffda91a8';c.lineWidth=2;c.stroke();
 const soft=document.createElement('canvas');soft.width=soft.height=112;
 const b=soft.getContext('2d');
 if('filter' in b){b.filter='blur('+softness+'px)';b.drawImage(image,0,0)}
 else{
  // A finite blur kernel for Safari versions without canvas filters.
  for(let i=0;i<80;i++){
   const a=i*2.4,r=Math.sqrt(-2*Math.log((i+.5)/80))*softness;
   b.globalAlpha=.017;b.drawImage(image,r*Math.cos(a),r*Math.sin(a))
  }
 }
 return soft
}
const tones=[['#a9601a','#ffca68'],['#8e4117','#efa964'],['#814452','#df9e93'],['#593257','#cba2c3'],['#9b5316','#ffe1a2']];
const rnd=Math.random;
function layer(canvas,index){
 const c=canvas.getContext('2d',{alpha:true});
 const min=[8,14,22][index],blur=[17,4.6,9][index],opacity=[.42,.51,.50][index];
 const atlas=tones.map(pair=>sprite(...pair,blur));
 let petals=[],w=1,h=1,motes=[];
 function seed(fresh){
  const z=rnd();
  return {x:rnd()*(w+32)-16,y:fresh?-40-rnd()*100:rnd()*h,
    speed:(18+index*17)+z*15,d:min+(index===2?12:6)*z,a:rnd()*6.28,turn:rnd()*1.45-.725,
    flip:1.2+rnd()*2.2,sway:14+rnd()*30,osc:.5+rnd()*.9,r:0,b:0,
    image:atlas[Math.floor(rnd()*(index?5:3))],alpha:(.65+.35*z)*opacity}
 }
 function resize(){
  const sx=innerWidth/w,sy=innerHeight/h;
  w=innerWidth;h=innerHeight;
  const ratio=Math.min((touch?[.5,1,.65]:[.6,1.3,.75])[index],devicePixelRatio,Math.sqrt(1400000/(w*h)));
  canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  c.setTransform(ratio,0,0,ratio,0,0);
  const n=Math.round(clamp(w*h/58000,9,24));
  // Keep the existing field through rotation and browser bar changes.
  const count=[n,Math.round(n*.72),w<900?4:6][index];
  petals.length=Math.min(count,petals.length);
  for(const petal of petals){petal.x*=sx;petal.y*=sy}
  while(petals.length<count)petals.push(seed(false));
  if(!index){
   motes.length=Math.min(n*5,motes.length);
   for(const mote of motes){mote[0]*=sx;mote[1]*=sy}
   while(motes.length<n*5)motes.push([rnd()*w,rnd()*h,rnd(),rnd()*6.28])
  }
 }
 resize();
 addEventListener('resize',()=>{if(w!==innerWidth||Math.abs(h-innerHeight)>110)resize()});
 return (dt,time,p,burst,air)=>{
  c.clearRect(0,0,w,h);
  const mx=(1+p.x)*w*.5,my=(1+p.y)*h*.5;
  c.fillStyle='#ffce79';
  for(const [x,y,z,a] of motes){
   const u=x+Math.sin(time*.49+a)*24, v=h-(h+y+time*(4+z*13))%h;
   const glow=clamp(1-Math.hypot(u-mx,v-my)/160)*p.power;
   c.globalAlpha=.13+.33*(.5+.5*Math.sin(time*(1+z)+a))+.4*glow;
   c.beginPath();c.arc(u,v,.5+z+glow*1.35,0,6.29);c.fill()
  }
  for(const [i,f] of petals.entries()){
   const osc=f.a+time*f.osc;
   f.x+=Math.cos(osc*.34)*dt*6;f.y+=f.speed*dt*(1+.6*burst)-air*(index+1)*.025;
   const x=f.x+Math.sin(osc)*f.sway-p.x*(index+1)*11;
   const y=f.y+Math.cos(osc)*6-p.y*(index+1)*8;
   const dx=x-mx,dy=y-my,d=Math.hypot(dx,dy)||1;
   const push=clamp(1-d/140)*p.power*92;
   f.r+=((dx/d*push+(x/w-.5)*burst*450)-f.r)*dt*4;
   f.b+=((dy/d*push+(y/h-.5)*burst*230)-f.b)*dt*4;
   const flip=Math.abs(Math.cos(f.a+time*f.flip));
   const size=f.d*1.88;
   c.save();c.translate(x+f.r,y+f.b);c.rotate(f.a+time*f.turn+Math.sin(osc)*.5);
   c.scale(.25+.75*flip,.82+.18*Math.cos(osc*.57));
   c.globalAlpha=f.alpha*(.55+.45*flip);c.drawImage(f.image,-size*.5,-size*.5,size,size);
   c.restore();
   if(f.y>h+42||f.x<-72||f.x>w+72)petals[i]=seed(true)
  }
 }
}

export function gardenScene(el,state){
 const sky=$('#blossoms'),arbor=$('#arbor'),planes=Array.from(document.querySelectorAll('.air'),layer);
 const group=$('.flora'),pointer=state.pointer;
 let gpu,time=0,burst=0,scroll=scrollY,elapsed=0,previous=-1;
 function resize(){
  const r=Math.min(1.25,Math.sqrt((touch?560000:1350000)/(innerWidth*innerHeight)));
  sky.width=innerWidth*r;sky.height=innerHeight*r
 }
 function clear(){
  if(!reduced.matches)return;
  sky.hidden=true;group.style.opacity='';group.style.transform='';
  el.style.removeProperty('--px');el.style.removeProperty('--py');burst=0;previous=-1
 }
 reduced.addEventListener('change',clear);
 addEventListener('resize',()=>{previous=-1;if(gpu)resize()});
 loop(null,(dt)=>{
  time+=dt;
  const goal=Number(state.burst&&state.progress<.5);
  // Keep the scroll-bound cover at display rate, but avoid compositing three
  // full-screen particle layers at 90–120 Hz during an idle mobile orbit.
  elapsed+=dt;
  if(touch&&!goal&&!burst&&state.progress===previous&&elapsed<1/30-.001)return;
  dt=elapsed;elapsed=0;
  const delta=clamp(scrollY-scroll,-65,65);scroll=scrollY;
  const wasBurst=burst;
  burst+=(goal-burst)*Math.min(1,dt*(goal>burst?2.5:3));
  if(burst<.001)burst=0;
  if(state.progress<.88&&(!touch||burst||wasBurst||previous!==state.progress||pointer.power)){
   // A quick tap should start navigation without compiling a new shader.
   if(goal&&(!touch||burst>.25)&&gpu===undefined&&arbor.naturalWidth){
    try{resize();gpu=canopy(sky,arbor,state)}catch{gpu=null}
   }
   const b=smooth(0,1,burst);
   sky.hidden=!gpu||!burst;
   if(gpu&&burst)gpu(time,burst,pointer.x,-pointer.y,pointer.power);
   group.style.opacity=1-(gpu?.91:.35)*b;
   group.style.transform='translate3d(0,'+(-state.progress*innerHeight*.14)+'px,0) scale('+(1+.15*b+.2*state.progress)+')';
   el.style.setProperty('--px',pointer.x);el.style.setProperty('--py',pointer.y);
  }
  previous=state.progress;
  for(const draw of planes)draw(dt,time,pointer,burst,delta)
 })
}
