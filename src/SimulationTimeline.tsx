import { useRef } from "react";
import { PauseIcon, PlayIcon } from "./components/Icons";
export function formatClock(t:number){const s=Math.max(0,Math.floor(t));return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,"0")).join(":")}
type Props={time:number;run:boolean;rate:number;play:(r:boolean)=>void;speed:(n:number)=>void;seek:(t:number,pause?:boolean)=>void;events:{at:number;label:string}[]}
export function SimulationTimeline({time,run,rate,play,speed,seek,events}:Props){
 const resume=useRef(false),drag=useRef(false),end=Math.max(3600,Math.ceil((time+1)/3600)*3600);
 function start(){drag.current=true;resume.current=run;play(false)}
 function stop(){if(drag.current){drag.current=false;if(resume.current)play(true)}}
 return <div className="command-timeline" aria-label="Timeline mô phỏng">
  <div className="timeline-play"><button onClick={()=>seek(0)} title="Về đầu" aria-label="Về đầu">↺</button><button aria-label="Lùi 10 giây" onClick={()=>seek(Math.max(0,time-10),false)}>−10s</button>
  <button className="timeline-start" onClick={()=>play(!run)} aria-label={run?"Tạm dừng":"Tiếp tục"}>{run?<PauseIcon/>:<PlayIcon/>}</button>
  <button aria-label="Tiến 10 giây" onClick={()=>seek(time+10,false)}>+10s</button><strong aria-label="Đồng hồ mô phỏng">{formatClock(time)}</strong></div>
  <div className="timeline-track"><div className="event-marks">{events.filter(e=>e.at>=0&&e.at<=end).map((e,i)=><button key={i} className="event-mark" style={{left:e.at/end*100+"%"}} title={formatClock(e.at)+" · "+e.label} aria-label={formatClock(e.at)+" "+e.label} onClick={()=>seek(e.at)} />)}</div>
   <input aria-label="Tua thời gian mô phỏng" type="range" min={0} max={end} step={1} value={Math.floor(time)} onPointerDown={start} onPointerUp={stop} onPointerCancel={stop} onBlur={stop} onChange={e=>seek(+e.target.value,false)} />
   <div className="timeline-ticks"><span>00:00:00</span><span>{formatClock(end/2)}</span><span>{formatClock(end)}</span></div>
  </div>
  <label className="timeline-rate">Tốc độ<select value={rate} onChange={e=>speed(+e.target.value)} aria-label="Tốc độ mô phỏng">{[.5,1,2,5,10,30].map(n=><option key={n} value={n}>{n.toLocaleString("vi-VN")}×</option>)}</select></label>
 </div>
}
