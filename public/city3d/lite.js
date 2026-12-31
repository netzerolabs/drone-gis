'use strict';
const $=id=>document.getElementById(id), canvas=$('map'), ctx=canvas.getContext('2d');
let city, walls, names, ground, flat=false, scale=1, x=4800,y=4900, W=1,H=1, scheduled=false, pin=-1;
const Q=.15, CH=300, NX=32, NY=33, colors=['#7195a1','#8dbcb6','#e2c77a','#ef985e','#ee666a'];
const fmt=n=>n.toLocaleString('vi-VN');
function size(){W=canvas.clientWidth;H=canvas.clientHeight;canvas.width=W;canvas.height=H;drawSoon()}
function home(){x=4800;y=4900;scale=Math.min(W/10400,H/7200);pin=-1;drawSoon()}
function drawSoon(){if(!scheduled){scheduled=true;requestAnimationFrame(()=>{scheduled=false;draw()})}}
const sy=()=>flat?1:.68;
function screen(px,py,h=0){return [W/2+(px-x)*scale,H/2-(py-y)*scale*sy()-(flat?0:h*scale*.92)]}
function zoom(f){scale=Math.max(.025,Math.min(5,scale*f));drawSoon()}
function heightColor(h){return colors[h<8?0:h<20?1:h<50?2:h<120?3:4]}
function draw(){
 ctx.fillStyle='#091a27';ctx.fillRect(0,0,W,H);if(!city)return;
 const p0=screen(0,0), p1=screen(9600,9800);
 if(ground)ctx.drawImage(ground,p0[0],p1[1],p1[0]-p0[0],p0[1]-p1[1]);
 const left=Math.max(0,Math.floor((x-W/(2*scale)-200)/CH)),right=Math.min(NX-1,Math.floor((x+W/(2*scale)+200)/CH));
 const bottom=Math.max(0,Math.floor((y-H/(2*scale*sy())-400)/CH)),top=Math.min(NY-1,Math.floor((y+H/(2*scale*sy())+400)/CH));
 // Full-resolution points at overview, actual source wall geometry when zoomed.
 for(let cy=top;cy>=bottom;cy--)for(let cx=left;cx<=right;cx++){
   const c=cy*NX+cx;
   for(let b=city.cstart[c];b<city.cstart[c+1];b++){
     const raw=city.info[b*4],h=city.H[b]/10, px=(raw&65535)*Q,py=(raw>>>16)*Q;
     const [sx,by]=screen(px,py),[tx,ty]=screen(px,py,h);
     if(sx< -80||sx>W+80||by < -80||ty>H+80)continue;
     ctx.fillStyle=heightColor(h);
     if(scale<.24){const d=Math.max(.7,scale*4);if(!flat&&h*scale>.8){ctx.fillStyle='#3b626e';ctx.fillRect(tx,ty,d,Math.max(d,by-ty));ctx.fillStyle=heightColor(h)}ctx.fillRect(tx,ty,d,d);continue;}
     const a=city.wallAt[b],e=city.wallAt[b+1];ctx.beginPath();
     for(let j=a;j<e;j++){
       const o=j*12, p=screen(walls.getUint16(o,true)*Q,walls.getUint16(o+2,true)*Q,h),q=screen(walls.getUint16(o+4,true)*Q,walls.getUint16(o+6,true)*Q,h);
       if(!flat){const p0=screen(walls.getUint16(o,true)*Q,walls.getUint16(o+2,true)*Q),q0=screen(walls.getUint16(o+4,true)*Q,walls.getUint16(o+6,true)*Q);ctx.moveTo(p0[0],p0[1]);ctx.lineTo(q0[0],q0[1]);ctx.lineTo(q[0],q[1]);ctx.lineTo(p[0],p[1]);ctx.closePath();}
       else {ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);}
     }if(flat){ctx.strokeStyle=heightColor(h);ctx.lineWidth=1;ctx.stroke()}else ctx.fill();
     if(a===e)ctx.fillRect(tx,ty,1,1);
   }
 }
 for(let b=city.N;b<city.NT;b++){const raw=city.info[b*4],h=city.info[b*4+1]/10,[sx,by]=screen((raw&65535)*Q,(raw>>>16)*Q),[,ty]=screen((raw&65535)*Q,(raw>>>16)*Q,h);ctx.fillStyle='#edb461';ctx.fillRect(sx-2,ty,Math.max(4,scale*10),Math.max(4,by-ty));}
 if(pin>=0){const raw=city.info[pin*4], [sx,ty]=screen((raw&65535)*Q,(raw>>>16)*Q,city.info[pin*4+1]/10);ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(sx,ty,8,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#fff';ctx.fillText(names.get(pin)||'Công trình',sx+12,ty);}
}
const worker=new Worker('./worker.js');
worker.onmessage=({data:m})=>{if(m.type==='progress'){$('summary').textContent='Đang tải · '+Math.round(m.p*100)+'%';}else if(m.type==='stage'){$('summary').textContent='Đang giải nén hình học…';}else if(m.type==='error'){$('summary').textContent='Không đọc được dữ liệu. Hãy tải lại trang.';worker.terminate();}else if(m.type==='ready'){
 city=m.out;walls=new DataView(city.walls);names=new Map(city.names);
 ground=document.createElement('canvas');ground.width=city.GX/2;ground.height=city.GY/2;const gc=ground.getContext('2d'),im=gc.createImageData(ground.width,ground.height);
 for(let py=0;py<ground.height;py++)for(let px=0;px<ground.width;px++){const src=((city.GY-1-py*2)*city.GX+px*2)*4,dst=(py*ground.width+px)*4,water=city.ground[src]>128,green=city.ground[src+1]/255, built=city.ground[src+2]/255;im.data[dst]=water?17:22+green*9+built*10;im.data[dst+1]=water?65:35+green*32+built*8;im.data[dst+2]=water?88:38+green*5+built*10;im.data[dst+3]=255}gc.putImageData(im,0,0);
 for(let i=0;i<city.landmarks.length;i++){const lm=city.landmarks[i];if(lm.n)names.set(city.N+i,lm.n);}
 $('summary').textContent=fmt(city.N)+' khối nhà · '+city.landmarks.length+' công trình nổi bật';
 const fragment=document.createDocumentFragment();for(const [id,name] of names){const option=document.createElement('option');option.value=name;option.dataset.id=id;fragment.append(option)}$('places').append(fragment);worker.terminate();home();
 }};
worker.onerror=()=>{$('summary').textContent='Không tải được worker. Hãy tải lại trang.';};
worker.postMessage({url:'city.json',total:5066444,names:'names.json'});
let drag;canvas.addEventListener('pointerdown',e=>{drag=[e.clientX,e.clientY,x,y];canvas.setPointerCapture(e.pointerId)});
canvas.addEventListener('pointermove',e=>{if(!drag)return;x=drag[2]-(e.clientX-drag[0])/scale;y=drag[3]+(e.clientY-drag[1])/(scale*sy());drawSoon()});
for(const e of ['pointerup','pointercancel'])canvas.addEventListener(e,()=>{drag=null});canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0015))},{passive:false});
$('plus').onclick=()=>zoom(1.5);$('minus').onclick=()=>zoom(1/1.5);$('home').onclick=home;$('mode').onclick=()=>{flat=!flat;$('mode').textContent=flat?'2.5D':'2D';$('mode').setAttribute('aria-pressed',String(flat));drawSoon()};
$('search').onsubmit=e=>{e.preventDefault();if(!city)return;const q=$('query').value.trim().toLocaleLowerCase('vi');if(!q)return;const found=[...names].find(([,n])=>n.toLocaleLowerCase('vi')===q)||[...names].find(([,n])=>n.toLocaleLowerCase('vi').includes(q));if(!found){$('summary').textContent='Không tìm thấy địa danh này';return}pin=found[0];const a=city.info[pin*4];x=(a&65535)*Q;y=(a>>>16)*Q;scale=1.1;$('summary').textContent=found[1]+' · ≈ '+Math.round(city.info[pin*4+1]/10)+' m';drawSoon()};
canvas.addEventListener('keydown',e=>{const d=80/scale;if(e.key==='ArrowLeft')x-=d;else if(e.key==='ArrowRight')x+=d;else if(e.key==='ArrowUp')y+=d;else if(e.key==='ArrowDown')y-=d;else if(e.key==='+')zoom(1.5);else if(e.key==='-')zoom(1/1.5);else return;e.preventDefault();drawSoon()});
addEventListener('resize',size);size();home();
