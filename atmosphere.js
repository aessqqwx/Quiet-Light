import {$,clamp,smooth,reduced,loop} from './ui.js';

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
function sprite(a,b,blur){
 const image=document.createElement('canvas');image.width=image.height=104;
 const c=image.getContext('2d');c.translate(52,52);c.filter='blur('+blur+'px)';
 const fill=c.createLinearGradient(0,-29,0,29);fill.addColorStop(0,b);fill.addColorStop(1,a);
 c.fillStyle=fill;c.beginPath();c.moveTo(0,30);
 c.bezierCurveTo(-31,-1,-17,-34,-2.5,-28);c.lineTo(0,-24);c.lineTo(2.5,-28);
 c.bezierCurveTo(22,-30,29,2,0,30);c.fill();return image
}
export async function gardenScene(el,state){
 const img=$('#arbor'),sky=$('#blossoms'),dust=$('#petals'),c=dust.getContext('2d');
 await img.decode();
 let gpu;
 try{gpu=canopy(sky,img,state)}catch{gpu=null}
 const atlas=[['#c93a7c','#ffc2de'],['#d8466e','#ffd0d9'],['#7c4ad0','#e0cbff'],['#e2804a','#ffdcb4'],['#b0378f','#ffb3e0']].map(([a,b])=>[0,1.5,4,8].map(n=>sprite(a,b,n)));
 let w,h,petals=[],motes=[],burst=0,x=0,y=0,hover=0,time=0;
 const sparks=['#ffaf77','#f7a7c7','#c7a6ff','#ffd9b1'].map(color=>{
  const sprite=document.createElement('canvas');sprite.width=sprite.height=64;
  const brush=sprite.getContext('2d'),glow=brush.createRadialGradient(32,32,0,32,32,32);
  glow.addColorStop(0,'#fffaef');glow.addColorStop(.12,color+'ee');glow.addColorStop(.34,color+'50');glow.addColorStop(1,color+'00');
  brush.fillStyle=glow;brush.fillRect(0,0,64,64);return sprite
 });
 const rnd=Math.random;
 function petal(fresh){
  const z=rnd(),set=atlas[Math.floor(rnd()*5)];
  return {x:rnd()*w,y:fresh?rnd()*h:-60-rnd()*280,z,size:9+z*z*44,fall:18+z*46+rnd()*10,
   sway:14+rnd()*30,a:rnd()*6.28,osc:.5+rnd()*.9,spin:rnd()*1.6-.8,flip:1.2+rnd()*2.2,vx:0,vy:0,
   image:set[z>.88?3:z>.72?2:z<.12?1:0]}
 }
 function size(){
  w=el.clientWidth;h=el.clientHeight;
  const ratio=Math.min(devicePixelRatio,1.7,Math.sqrt(2300000/(w*h)));
  dust.width=w*ratio;dust.height=h*ratio;c.setTransform(ratio,0,0,ratio,0,0);
  const r=Math.min(1.35,Math.sqrt(1610000/(w*h)));sky.width=w*r;sky.height=h*r;
  petals=Array.from({length:clamp(w*h/19000,30,80)},()=>petal(true));
  motes=Array.from({length:Math.min(950,w*h/1400)},()=>[rnd(),rnd(),rnd(),rnd()*6.28])
 }
 size();new ResizeObserver(size).observe(el);
 const halo=c.createRadialGradient(0,0,0,0,0,1);halo.addColorStop(0,'#efc7ff55');halo.addColorStop(1,'#a565ff00');
 function frame(dt){
  const {pointer:p,progress}=state,k=1-Math.exp(-dt*3);
  x+=(p.x-x)*k;y+=(p.y-y)*k;hover+=(Number(p.overHero)-hover)*k;
  const goal=Math.max(+state.burst,smooth(.025,.53,progress));
  burst+=(goal-burst)*Math.min(1,dt*(goal>burst?2.5:3));if(burst<.001)burst=0;
  time+=dt*(1-.88*burst);
  const b=smooth(0,1,burst);
  if(gpu){
    if(burst||sky.style.visibility!=='hidden')gpu(time,burst,x,y,hover);
    sky.style.visibility=burst?'visible':'hidden';
  }
  img.style.opacity=1-smooth(.03,.81,burst);
  img.style.transform='translate3d('+(-x*9)+'px,'+(y*7)+'px,0) scale('+(1.034+.009*Math.sin(time*.4)+b*.15)+')';
  c.clearRect(0,0,w,h);const mx=(x+1)*w/2,my=(1-y)*h/2;
  if(hover>.02){
   c.save();c.translate(mx,my);const radius=Math.min(w*.36,h*.33);c.scale(radius,radius);
   c.globalCompositeOperation='screen';c.globalAlpha=hover*.6;c.fillStyle=halo;c.fillRect(-1,-1,2,2);c.restore()
  }
  c.fillStyle='#ffdee6';
  for(let i=0;i<motes.length;i++){
    const [u,v,z,a]=motes[i],dx=(u-.5)*w,dy=(v-.5)*h;
    let px=w*.5+dx*(1+progress*.48)+Math.sin(a+time*.16)*10-x*18*z,
        py=h*.5+dy*(1+progress*.48)+Math.cos(a+time*.21)*12+y*9*z;
    if(!gpu&&b>.002){
      px+=b*(dx*.38+Math.sin(a+time*.11)*50);
      py+=b*(dy*.35+Math.cos(a+time*.16)*38)
    }
    const rx=px-mx,ry=py-my,repel=hover*clamp(1-Math.hypot(rx,ry)/165);
    px+=rx*repel*.58;py+=ry*repel*.58;
    const r=.25+.62*z*z+repel*.65+(!gpu?b*1.6:0);
    c.globalAlpha=clamp(.06+.16*(1+Math.sin(time*.56+a))+repel*.7+b*.15);
    if(!gpu&&b>.002){
     const radius=1+b*(2+19*z*z*z);
     c.globalAlpha=clamp(c.globalAlpha+b*z*.43);
     c.drawImage(sparks[i%4],px-radius,py-radius,radius*2,radius*2)
    }else{c.beginPath();c.arc(px,py,r,0,6.284);c.fill()}
  }
  c.globalAlpha=1;
  for(let i=0;i<petals.length;i++){
   const f=petals[i],z=f.z,osc=f.a+time*f.osc;
   f.vx+=(b*260*z*(f.x/w-.5)*2-f.vx)*dt*4;f.vy+=(b*160*z*(f.y/h-.5)*2-f.vy)*dt*4;
   f.x+=f.vx*dt;f.y+=(f.fall*(1+.6*b)+f.vy)*dt;
   const px=f.x+Math.sin(osc)*f.sway-x*30*(.2+z),py=f.y+y*17*(.2+z);
   if(py>h+58||px< -90||px>w+90){petals[i]=petal(false);continue}
   const rx=px-mx,ry=py-my,repel=hover*clamp(1-Math.hypot(rx,ry)/175);
   const flip=Math.abs(Math.cos(f.a+time*f.flip));
   c.save();c.translate(px+repel*.46*rx,py+repel*.46*ry);c.rotate(f.a+time*f.spin);
   c.globalAlpha=(.45+z*.44)*(.55+.45*flip)*(1-b*.62)*(1-.55*clamp(1-Math.abs(px/w-.5)*4));
   c.scale(.25+.75*flip,1);c.drawImage(f.image,-f.size/2,-f.size/2,f.size,f.size);c.restore()
  }
 }
 const sync=loop(el,frame,()=>state.progress<.76);
 addEventListener('scroll',sync,{passive:true});
 reduced.addEventListener('change',()=>{if(reduced.matches){img.removeAttribute('style');c.clearRect(0,0,w,h);sky.style.visibility='hidden'}})
}
