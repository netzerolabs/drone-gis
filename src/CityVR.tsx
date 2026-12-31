import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import "./cityVR.css";
import { CITY_VR_CYCLE as CYCLE, tourPose } from "./engines/cityVRTour";

type City = {
  N: number; NT: number; info: Uint32Array; H: Uint16Array;
  wallAt: Uint32Array; walls: ArrayBuffer; cstart: Uint32Array;
  landmarks: { n: string; h: number }[]; names: [number, string][];
  ground: Uint8Array; GX: number; GY: number;
};
type CameraMode = "chase" | "fpv" | "overview";
type Phase = "loading" | "ready" | "error";
type Control = { running: boolean; mode: CameraMode; time: number; speed: number };
type Engine = { dispose: () => void; xr?: () => Promise<void> };
const N = 176831;
const fmt = (n: number) => n.toLocaleString("vi-VN");
const BASE = "./city3d/";
const Q = .15;
const meter = .01;
function center(city: City, i: number) {
  const a = city.info[i * 4];
  return [(a & 65535) * Q, (a >>> 16) * Q] as const;
}
function makeGround(city: City) {
  const c = document.createElement("canvas");
  c.width = city.GX / 2; c.height = city.GY / 2;
  const ctx = c.getContext("2d")!;
  const data = ctx.createImageData(c.width, c.height);
  for (let py = 0; py < c.height; py++) for (let px = 0; px < c.width; px++) {
    const s = ((city.GY - 1 - py * 2) * city.GX + px * 2) * 4;
    const d = (py * c.width + px) * 4;
    const w = city.ground[s] > 128, g = city.ground[s+1] / 255, b = city.ground[s+2] / 255;
    data.data[d] = w ? 35 : 100 + 22 * g + 8 * b;
    data.data[d+1] = w ? 100 : 113 + 42 * g + 7 * b;
    data.data[d+2] = w ? 130 : 106 + 12 * g + 10 * b;
    data.data[d+3] = 255;
  }
  ctx.putImageData(data, 0, 0);
  return c;
}
type Callback = { backend: (s: string) => void; xr: (s: boolean) => void; clock: (s: number) => void; error: (s: string) => void };
function webgl(host: HTMLDivElement, city: City, controls: Control, notify: Callback): Engine {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "low-power", alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.35));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType("local");
  renderer.xr.setFramebufferScaleFactor(.8);
  renderer.xr.setFoveation(1);
  renderer.domElement.setAttribute("aria-label", "Cảnh VR drone tham quan trên bản đồ TP.HCM");
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#9ec7da");
  scene.fog = new THREE.FogExp2("#abcbd9", .016);
  const camera = new THREE.PerspectiveCamera(66, 1, .045, 180);
  const rig = new THREE.Group(); rig.add(camera); scene.add(rig);
  scene.add(new THREE.HemisphereLight("#e1f5ff", "#747b78", 2.1));
  const sun = new THREE.DirectionalLight("#fff5d2", 2.3); sun.position.set(-25, 45, -18); scene.add(sun);
  const groundTexture = new THREE.CanvasTexture(makeGround(city));
  groundTexture.colorSpace = THREE.SRGBColorSpace;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(96, 98), new THREE.MeshBasicMaterial({ map: groundTexture }));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  const walls = new DataView(city.walls), unit = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshLambertMaterial({ color: "white" });
  const obj = new THREE.Object3D(), color = new THREE.Color();
  // Spatially partitioned instancing retains all records while culling chunks.
  for (let cy = 0; cy < 33; cy += 4) for (let cx = 0; cx < 32; cx += 4) {
    const ranges: [number, number][] = [];
    for (let r = cy; r < Math.min(33, cy + 4); r++) for (let c = cx; c < Math.min(32, cx + 4); c++) {
      const i = r * 32 + c; ranges.push([city.cstart[i], city.cstart[i + 1]]);
    }
    const count = ranges.reduce((n, [s,e]) => n + e - s, 0);
    if (!count) continue;
    const mesh = new THREE.InstancedMesh(unit, material, count); let j = 0;
    for (const [s,e] of ranges) for (let i=s; i<e; i++) {
      const [px,py] = center(city,i), h = city.H[i] / 10;
      let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
      for (let k=city.wallAt[i]; k<city.wallAt[i+1]; k++) {
        const w=k*12;
        const ax=walls.getUint16(w,true)*Q, ay=walls.getUint16(w+2,true)*Q;
        const bx=walls.getUint16(w+4,true)*Q, by=walls.getUint16(w+6,true)*Q;
        minX=Math.min(minX,ax,bx); maxX=Math.max(maxX,ax,bx);
        minY=Math.min(minY,ay,by); maxY=Math.max(maxY,ay,by);
      }
      if (!Number.isFinite(minX)) { minX=px-2; maxX=px+2; minY=py-2; maxY=py+2; }
      obj.position.set(((minX+maxX)/2-4800)*meter, h*meter/2, (4900-(minY+maxY)/2)*meter);
      obj.scale.set(Math.max(.015,(maxX-minX)*meter), Math.max(.025,h*meter), Math.max(.015,(maxY-minY)*meter));
      obj.updateMatrix(); mesh.setMatrixAt(j,obj.matrix);
      const tint = ((city.info[i*4+3]>>>0)%13)/100;
      color.setHSL(h>45?.58:.09, h>45?.16:.11, .62+tint); mesh.setColorAt(j++,color);
    }
    mesh.instanceMatrix.needsUpdate=true; if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true; mesh.computeBoundingSphere(); scene.add(mesh);
  }
  // Distinct landmarks use simplified upright silhouettes at source centers.
  const lm = new THREE.InstancedMesh(unit, new THREE.MeshLambertMaterial({color:"#d1d3cd"}), city.NT-city.N);
  for(let j=0;j<city.NT-city.N;j++){
    const i=city.N+j,[px,py]=center(city,i),h=city.info[i*4+1]/10;
    obj.position.set((px-4800)*meter,h*meter/2,(4900-py)*meter);
    obj.scale.set(.32,Math.max(.04,h*meter),.32);obj.updateMatrix();lm.setMatrixAt(j,obj.matrix);
  }
  lm.computeBoundingSphere();scene.add(lm);
  // Decorative quadcopter used only as an avatar in this synthetic tour.
  const drone = new THREE.Group(), body = new THREE.MeshLambertMaterial({color:"#1d3446"}), accent = new THREE.MeshLambertMaterial({color:"#7ffbd7"});
  function part(geometry: THREE.BufferGeometry, mat: THREE.Material, x=0,y=0,z=0) {
    const m=new THREE.Mesh(geometry,mat);m.position.set(x,y,z);drone.add(m);return m;
  }
  part(new THREE.BoxGeometry(.23,.08,.3),body);
  part(new THREE.BoxGeometry(.17,.04,.08),accent,0,.055,-.07);
  const rotors: THREE.Mesh[]=[];
  for(const x of [-.22,.22])for(const z of [-.22,.22]){
    const arm=part(new THREE.BoxGeometry(.35,.035,.045),body,x/2,.01,z/2);arm.rotation.y=-Math.atan2(z,x);
    part(new THREE.CylinderGeometry(.052,.052,.05,10),accent,x,.015,z);
    const rotor=part(new THREE.BoxGeometry(.24,.012,.035),body,x,.055,z);rotors.push(rotor);
  }
  const cameraPod=part(new THREE.SphereGeometry(.041,10,8),accent,0,-.06,-.12);cameraPod.scale.z=1.2;
  scene.add(drone);
  let dirty=true;
  const resize=()=>{dirty=true;const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()};
  const ro=new ResizeObserver(resize);ro.observe(host);resize();
  const desired=new THREE.Vector3(), target=new THREE.Vector3(), up=new THREE.Vector3(0,1,0), viewRotation=new THREE.Matrix4();
  let prev=0,last=0,drawn=0,oldTime=-1,oldMode:CameraMode|undefined,session:XRSession|null=null,ended=false;
  let supported=false;
  if(navigator.xr) void navigator.xr.isSessionSupported("immersive-vr").then(ok=>{if(!ended){supported=ok;notify.xr(ok)}}).catch(()=>{});
  const onEnd=()=>{session=null;notify.backend("WebGL • 3D");controls.running=false;dirty=true;notify.clock(controls.time);};
  renderer.setAnimationLoop((ts)=>{
    const dt=Math.min(.06,Math.max(0,(ts-prev)/1000));prev=ts;
    if(controls.running)controls.time=(controls.time+dt*controls.speed)%CYCLE;
    if(!renderer.xr.isPresenting&&!dirty&&ts-drawn<32)return;
    if(!renderer.xr.isPresenting&&!dirty&&!controls.running&&oldTime===controls.time&&oldMode===controls.mode)return;
    dirty=false;drawn=ts;oldTime=controls.time;oldMode=controls.mode;
    const a=tourPose(controls.time);drone.position.set(a.x,a.y,a.z);drone.rotation.y=a.yaw+Math.PI;
    for(const r of rotors)r.rotation.y+=controls.running?dt*28:0;
    const ahead=tourPose(controls.time+2);
    // An XR headset gets a stationary viewpoint; the avatar can fly past.
    // This avoids forced artificial camera motion in immersive mode.
    if(renderer.xr.isPresenting){rig.position.set(0,5.8,14);rig.rotation.set(0,0,0);}
    else{
      if(controls.mode==="overview"){desired.set(0,37,36);target.set(0,0,0)}
      else if(controls.mode==="fpv"){desired.set(a.x,a.y+.07,a.z);target.set(ahead.x,ahead.y-1.25,ahead.z)}
      else{desired.set(a.x-3*Math.sin(a.yaw),a.y+1.8,a.z-3*Math.cos(a.yaw));target.set(a.x,a.y-.35,a.z)}
      rig.position.copy(desired);viewRotation.lookAt(desired,target,up);rig.quaternion.setFromRotationMatrix(viewRotation);
      camera.position.set(0,0,0);camera.quaternion.identity();
    }
    drone.visible = controls.mode!=="fpv" || renderer.xr.isPresenting;
    renderer.render(scene,camera);
    if(ts-last>160){notify.clock(controls.time);last=ts}
  });
  const loss=(e:Event)=>{e.preventDefault();notify.error("WebGL bị ngắt. Chuyển sang bản đồ Canvas nhẹ.")};
  renderer.domElement.addEventListener("webglcontextlost",loss);
  notify.backend("WebGL • 3D");
  return {
    xr: async()=>{
      if(!supported||!navigator.xr)return;
      if(session){await session.end();return;}
      const s=await navigator.xr.requestSession("immersive-vr",{optionalFeatures:["local-floor"]});
      if(ended){await s.end();return;}
      session=s;s.addEventListener("end",onEnd,{once:true});
      try{await renderer.xr.setSession(s);notify.backend("WebXR • Kính VR");}catch(e){await s.end();throw e;}
    },
    dispose(){
      ended=true; if(session){session.removeEventListener("end",onEnd);void session.end().catch(()=>{})}
      renderer.setAnimationLoop(null);ro.disconnect();renderer.domElement.removeEventListener("webglcontextlost",loss);
      const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>();
      scene.traverse(o=>{if(o instanceof THREE.Mesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m)}if(o instanceof THREE.InstancedMesh)o.dispose()});
      for(const g of geometries)g.dispose();for(const m of materials)m.dispose();
      groundTexture.dispose();renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();
    }
  };
}
function canvasFallback(host: HTMLDivElement, city: City, controls: Control, notify: Callback): Engine {
  const canvas=document.createElement("canvas"); canvas.setAttribute("aria-label","Cảnh drone mô phỏng 2.5D từ dữ liệu gốc");host.appendChild(canvas);
  const ctx=canvas.getContext("2d");if(!ctx)throw Error("Canvas không khả dụng");
  const ground=makeGround(city), layer=document.createElement("canvas");layer.width=1440;layer.height=1470;
  const l=layer.getContext("2d")!;l.drawImage(ground,0,0,layer.width,layer.height);
  for(let i=0;i<city.NT;i++){
    const [px,py]=center(city,i),h=city.info[i*4+1]/10;
    l.fillStyle=i>=city.N?"#fac06b":h>40?"#e4b777":"#d4dfdc";
    const x=px/9600*layer.width,y=(1-py/9800)*layer.height;
    const d=i>=city.N?3:Math.min(3,.85+h*.025);l.fillRect(x,y,d,d);
  }
  let W=1,H=1,prev=0,last=0,frame=0;
  const resize=()=>{W=Math.max(1,host.clientWidth);H=Math.max(1,host.clientHeight);canvas.width=W;canvas.height=H};
  const ro=new ResizeObserver(resize);ro.observe(host);resize();
  notify.backend("Canvas • 2.5D nhẹ");notify.xr(false);
  const draw=(ts:number)=>{
    const dt=Math.min(.1,Math.max(0,(ts-prev)/1000));prev=ts;
    if(controls.running)controls.time=(controls.time+dt*controls.speed)%CYCLE;
    const p=tourPose(controls.time),px=(p.x+48)/96*layer.width,py=(p.z+49)/98*layer.height;
    const zoom=controls.mode==="overview"?Math.min(W/layer.width,H/layer.height):Math.min(W,H)/660;
    const cx=controls.mode==="overview"?layer.width/2:px,cy=controls.mode==="overview"?layer.height/2:py;
    const bx=W/2-cx*zoom,by=H/2-cy*zoom;
    ctx.fillStyle="#122335";ctx.fillRect(0,0,W,H);ctx.drawImage(layer,bx,by,layer.width*zoom,layer.height*zoom);
    const x=bx+px*zoom,y=by+py*zoom;
    ctx.save();ctx.translate(x,y);ctx.rotate(-p.yaw);
    ctx.fillStyle="#0b1b29";ctx.strokeStyle="#75ffdb";ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(0,0,20,0,Math.PI*2);ctx.stroke();
    ctx.beginPath();ctx.moveTo(0,-14);ctx.lineTo(10,10);ctx.lineTo(0,5);ctx.lineTo(-10,10);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.restore();ctx.fillStyle="#061824";ctx.fillRect(x+22,y-14,125,24);ctx.fillStyle="#80ffdd";ctx.font="12px system-ui";ctx.fillText("DRONE • MÔ PHỎNG",x+27,y+2);
    if(ts-last>160){notify.clock(controls.time);last=ts}frame=requestAnimationFrame(draw);
  };frame=requestAnimationFrame(draw);
  return{dispose(){cancelAnimationFrame(frame);ro.disconnect();canvas.remove()}};
}

export default function CityVR() {
  const host=useRef<HTMLDivElement>(null), engine=useRef<Engine|null>(null);
  const controls=useRef<Control>({running:!matchMedia("(prefers-reduced-motion: reduce)").matches,mode:"chase",time:0,speed:1});
  const [phase,setPhase]=useState<Phase>("loading"),[progress,setProgress]=useState(0),[backend,setBackend]=useState("Đang khởi tạo"),[supportsXR,setSupportsXR]=useState(false);
  const [time,setTime]=useState(0),[running,setRunning]=useState(controls.current.running),[mode,setMode]=useState<CameraMode>("chase"),[speed,setSpeed]=useState(1),[error,setError]=useState(""),[count,setCount]=useState({N:0,NT:0}),[attempt,retry]=useState(0);
  useEffect(()=>{
    let alive=true, data:City|undefined;
    const worker=new Worker(BASE+"worker.js");
    const notify:Callback={backend:s=>setBackend(s),xr:s=>setSupportsXR(s),clock:s=>{setTime(s);setRunning(controls.current.running)},error:s=>{
      setError(s);engine.current?.dispose();engine.current=null;if(alive&&data&&host.current){if(controls.current.mode==="fpv"){controls.current.mode="chase";setMode("chase")}engine.current=canvasFallback(host.current,data,controls.current,notify)}
    }};
    worker.onmessage=({data:m})=>{
      if(!alive)return;
      if(m.type==="progress"){setProgress(Math.round(m.p*100));return}
      if(m.type==="stage"){setProgress(100);return}
      if(m.type==="error"){setError("Không giải nén được dữ liệu.");setPhase("error");worker.terminate();return}
      if(m.type==="ready"){
        worker.terminate();data=m.out as City;
        if(data.N!==N||data.NT<data.N){setError("Bộ dữ liệu không đúng cấu trúc.");setPhase("error");return}
        setCount({N:data.N,NT:data.NT});
        if(!host.current)return;
        try{engine.current=webgl(host.current,data,controls.current,notify)}
        catch{host.current.replaceChildren();try{engine.current=canvasFallback(host.current,data,controls.current,notify)}catch{setError("Không hỗ trợ WebGL hoặc Canvas.");setPhase("error");return}}
        setPhase("ready");
      }
    };
    worker.onerror=()=>{if(alive){setError("Không tải được dữ liệu gốc.");setPhase("error");worker.terminate()}};
    worker.postMessage({url:"city.json",names:"names.json",total:5066444});
    return()=>{alive=false;worker.terminate();engine.current?.dispose();engine.current=null};
  },[attempt]);
  const setPlaying=()=>{controls.current.running=!running;setRunning(!running)};
  const select=(v:CameraMode)=>{controls.current.mode=v;setMode(v)};
  const reset=()=>{controls.current.time=0;setTime(0)};
  async function enterXR(){try{await engine.current?.xr?.()}catch{setError("Không mở được phiên WebXR. Bạn có thể tiếp tục trên màn hình.")}}
  const lite=backend.includes("Canvas");
  return <div className="vr-workspace">
    <div className="vr-stage" ref={host}/>
    <div className="vr-hud">
      <div className="vr-badge"><span/> VR · TOUR DRONE GIẢ LẬP</div>
      <h1>TP. Hồ Chí Minh</h1>
      <div className="vr-muted">{phase==="ready" ? fmt(count.N)+" khối nhà · "+(count.NT-count.N)+" công trình nổi bật": "Đang nạp dữ liệu 3D gốc"}</div>
      <div className="vr-engine">{backend}</div>
    </div>
    {phase!=="ready"&&<div className="vr-loading" role="status"><h2>{phase==="error"?"Không thể mở bản đồ":"Đang tải thành phố"}</h2><p>{phase==="error"?error:progress<100?progress+"% · Đọc city.json":"Đang dựng hình học trong Web Worker…"}</p>{phase==="error"?<button onClick={()=>{setError("");setProgress(0);setPhase("loading");retry(x=>x+1)}}>Tải lại</button>:<progress value={progress} max={100}/>}</div>}
    <div className="vr-controls">
      <div className="vr-camera" role="group" aria-label="Góc nhìn VR">
        {([["chase","Theo drone"],["fpv","Góc drone"],["overview","Toàn cảnh"]] as const).map(([v,label])=><button key={v} className={mode===v?"on":""} aria-pressed={mode===v} disabled={lite&&v==="fpv"} onClick={()=>select(v)}>{label}</button>)}
      </div>
      <div className="vr-play">
        <button onClick={setPlaying} disabled={phase!=="ready"}>{running?"Tạm dừng":"Tiếp tục"}</button><button onClick={reset}>Về đầu</button>
        <label>Tốc độ <select value={speed} onChange={e=>{const v=Number(e.target.value);controls.current.speed=v;setSpeed(v)}}><option value="0.5">0,5×</option><option value="1">1×</option><option value="2">2×</option></select></label>
        <button disabled={!supportsXR||phase!=="ready"} onClick={()=>void enterXR()} title={supportsXR?"Mở trên kính VR":"Thiết bị chưa hỗ trợ WebXR"}>Kính VR / WebXR</button>
      </div>
      <label className="vr-time">Thời gian tour <input aria-label="Thời gian tour VR" type="range" min={0} max={CYCLE-.1} step={.1} value={time} onChange={e=>{const t=Number(e.target.value);controls.current.time=t;setTime(t)}}/><span>{Math.floor(time)} / {CYCLE} s</span></label>
      <p>{lite?"Canvas nhẹ: theo drone và toàn cảnh 2.5D; góc FPV và kính VR cần WebGL 2.":"Mô hình khối nhà giản lược; góc nhìn FPV và drone tham quan là hình ảnh giả lập."} Không dùng để dẫn đường hoặc điều khiển phương tiện thật.</p>
      {error&&phase==="ready"&&<p role="status">{error}</p>}
    </div>
  </div>;
}
