import {reduced,clamp} from './ui.js';

// A lossless ID pass from the same 3D camera. Each texel records the nearest
// visible mesh group, so even the gaps between two rings remain interactive.
export function partPicker(stage,film){
 const map=new Image(),lookup=document.createElement('canvas');
 lookup.width=400;lookup.height=250;
 const reader=lookup.getContext('2d',{willReadFrequently:true});
 const layer=document.createElement('div'),cut=document.createElement('canvas');
 const shadow=document.createElement('canvas');
 layer.className='part-lift';
 layer.setAttribute('aria-hidden','true');
 layer.append(shadow,cut);
 film.after(layer);
 const ctx=cut.getContext('2d');
 let frame=-1,view,pixels,selected=0,id=0,point;
 function reset(){
  if(!selected)return;
  selected=0;
  cut.style.removeProperty('transform');
  layer.classList.remove('lifted');
 }
 function select(){
  id=0;
  if(!point||!view||!map.naturalWidth||reduced.matches)return reset();
  const {left,top,w,h}=view;
  const x=Math.floor((point.x-left)*400/w),y=Math.floor((point.y-top)*250/h);
  if(x<0||x>=400||y<0||y>=250)return reset();
  if(!pixels){
   reader.drawImage(map,(frame%14)*400,Math.floor(frame/14)*250,400,250,0,0,400,250);
   pixels=reader.getImageData(0,0,400,250).data;
  }
  const group=pixels[4*(y*400+x)];
  if(!group)return reset();
  if(group!==selected){
   let a=399,b=249,c=0,d=0;
   for(let i=0;i<100000;i++)if(pixels[i*4]===group){
    const u=i%400,v=Math.floor(i/400);
    a=Math.min(a,u);b=Math.min(b,v);c=Math.max(c,u);d=Math.max(d,v);
   }
   const cols=c-a+1,rows=d-b+1;
   const mask=reader.createImageData(cols,rows);
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    if(pixels[4*((b+j)*400+a+i)]===group)mask.data[(j*cols+i)*4+3]=255;
   }
   reader.clearRect(0,0,400,250);
   reader.putImageData(mask,0,0);
   // Shade the exact footprint left behind by a lifted rim or screw.
   shadow.width=cols;shadow.height=rows;
   shadow.getContext('2d').putImageData(mask,0,0);
   const l=left+w*a/400,t=top+h*b/250,cw=w*cols/400,ch=h*rows/250;
   const scale=film.width/film.clientWidth;
   cut.width=Math.ceil(cw*scale);cut.height=Math.ceil(ch*scale);
   ctx.drawImage(lookup,0,0,cols,rows,0,0,cut.width,cut.height);
   ctx.globalCompositeOperation='source-in';
   ctx.drawImage(film,-l*scale,-t*scale);
   Object.assign(layer.style,{left:l+'px',top:t+'px',width:cw+'px',height:ch+'px'});
   selected=group;
   layer.classList.add('lifted');
  }
  const bounds=layer.getBoundingClientRect();
  const dx=clamp((point.x-bounds.left)/bounds.width-.5,-.5,.5);
  const dy=clamp((point.y-bounds.top)/bounds.height-.5,-.5,.5);
  const weight=group===1?.4:1;
  cut.style.transform='translate3d('+dx*weight*17+'px,'+(dy*12-5)*weight+'px,0) rotate('+dx*weight*4+'deg) scale('+(1+.035*weight)+')';
 }
 function queue(){if(!id)id=requestAnimationFrame(select)}
 stage.addEventListener('pointermove',event=>{
  if(event.pointerType==='touch'||!view)return;
  const rect=film.getBoundingClientRect();
  point={x:event.clientX-rect.left,y:event.clientY-rect.top};
  if(!map.src){map.onload=queue;map.src='assets/camera-sequence/groups.webp'}
  queue();
 });
 stage.addEventListener('pointerleave',()=>{point=null;reset()});
 return (index,rect)=>{
  reset();layer.hidden=true;pixels=null;
  frame=index>=8&&index<56?index-8:index>=138&&index<258?index-90:-1;
  view=frame<0||reduced.matches?null:rect;
  if(view){
   layer.hidden=false;
   // While scrubbing use the film directly. A stationary cursor should
   // never select a stream of unrelated parts passing underneath it.
  }
 };
}
