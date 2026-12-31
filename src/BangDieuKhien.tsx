import { useState, useMemo } from "react";
import { flightStats } from "./engines/flightStats";
import type { UrbanTwinState } from "./engines/urbanDroneTwinEngine";
import { DroneIcon } from "./components/Icons";
import "./bang.css";

const number = (v: number) =>
  v.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
function clock(t: number) {
  const sec = Math.max(0, Math.floor(t));
  return [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
}
type Props = {
  s: UrbanTwinState;
  time: number;
  id: string;
  choose: (key: string) => void;
  seek: (seconds: number) => void;
  follow: (key:string)=>void;
  stopName: (id: string) => string;
};
export function BangDieuKhien({ s, time, id, choose, seek, follow, stopName }: Props) {
  const [only, setOnly] = useState(false);
  // KPI/log data update at one simulated second; selected chart retains finer time.
  const second=Math.floor(time);
  const rows=useMemo(()=>s.drones.map(d=>flightStats(d,second,s.stops.find(a=>a.id===d.destination.stopId)?.slaMinutes??0)),[s,second]);
  const selected=rows.find(a=>a.d.droneId===id);
  const current=selected?flightStats(selected.d,time,selected.deadlineMin):undefined;
  const total=rows.reduce((n,r)=>n+r.completed,0),late=rows.reduce((n,r)=>n+(r.late?r.completed:0),0);
  const events=useMemo(()=>rows.filter(r=>!only||!selected||r.d.droneId===selected.d.droneId).flatMap(r=>r.events.map(e=>({...e,location:stopName(r.d.destination.stopId)}))).sort((a,b)=>b.at-a.at).slice(0,12),[rows,only,selected,stopName]);
  const van=s.vans.find(v=>v.vehicleId===id);
  const alerts=useMemo(()=>{
    const a:{key:string;level:"critical"|"warning"|"info";text:string}[]=[];
    for(const r of rows){if(r.battery<20)a.push({key:r.d.droneId,level:r.battery<12?"critical":"warning",text:"Pin ước tính "+r.battery+"%"});if(r.late)a.push({key:r.d.droneId,level:"warning",text:"Dự kiến trễ hạn"});}
    for(const v of s.vans){if(Math.abs(v.currentTempC-v.targetTempC)>2)a.push({key:v.vehicleId,level:"warning",text:"Lệch nhiệt độ mục tiêu hơn 2°C"});if(v.isRerouted)a.push({key:v.vehicleId,level:"info",text:"Đã đổi tuyến mô phỏng"});}
    return a;
  },[rows,s]);
  return (
    <aside className="monitor">
      <div className="heading">
        <h1>Bảng điều khiển</h1>
        <span className="monitor-live">DỮ LIỆU GIẢ LẬP</span>
      </div>
      <div className="totals">
        {[
          ["Đang giao", rows.filter((r) => !r.phase.returning).length],
          ["Đã giao", total],
          ["Đúng hạn", total - late],
          ["Trễ hạn", late],
          ["Hoạt động", s.kpis.totalActiveUnits],
          ["Đúng hạn %", total ? Math.round((total-late)*100/total)+"%" : "—"],
        ].map(([label, n]) => (
          <div key={label}>
            <small>{label}</small>
            <b>{n}</b>
          </div>
        ))}
      </div>
      <div className="heading alerts-title"><h2>Trung tâm cảnh báo</h2><small>{alerts.length} cảnh báo</small></div>
      <div className="alerts" aria-live="polite">
        {alerts.length?alerts.map((a,i)=><button key={a.key+i} className={"alert "+a.level} onClick={()=>follow(a.key)}><i/><b>{a.key}</b><span>{a.text}</span><span>Định vị</span></button>):<div className="alert-empty"><i/>Chưa có cảnh báo theo ngưỡng mô phỏng.</div>}
      </div>
      <div className="heading">
        <h2>Tiến độ chuyến bay</h2>
        <small>
          {s.noFlyZones.length} vùng cấm bay · {s.hazards.length} sự cố
        </small>
      </div>
      <div className="matrix">
        <div className="line labels">
          <span>Máy bay</span>
          <span>Chặng hiện tại</span>
          <span>Pin</span>
          <span>Tải</span>
          <span>Còn lại</span>
        </div>
        {rows.map(({ d, phase, percent, battery, remaining, kg }) => (
          <button
            className={"line " + (d.droneId === id ? "selected" : "")}
            key={d.droneId}
            onClick={() => choose(d.droneId)}
            onDoubleClick={()=>follow(d.droneId)}
            aria-pressed={id === d.droneId}
          >
            <b>{d.droneId}</b>
            <div>
              {phase.returning ? "Về bãi" : "Đi giao"} · {Math.floor(percent)}%
              <i>
                <em style={{ width: percent + "%", background: d.color }} />
              </i>
            </div>
            <span>{battery}%</span>
            <span>{number(kg)} kg</span>
            <span>{clock(Math.ceil(remaining)).slice(3)}</span>
          </button>
        ))}
      </div>
      {current && (
        <article>
          <div className="heading">
            <h3>
              <DroneIcon /> {id} · Chuyến {current.trip}
            </h3>
            <button onClick={()=>follow(id)} title="Theo sát phương tiện">Theo sát</button>
            <b>
              {current.phase.returning
                ? "Về bãi"
                : current.late
                  ? "Dự kiến trễ"
                  : "Trong hạn"}
            </b>
          </div>
          <div className="route">
            {current.d.origin.x === 0 ? "Quận 1" : "Bình Thạnh"}{" "}
            {current.phase.returning ? "←" : "→"}{" "}
            {stopName(current.d.destination.stopId)}
          </div>
          <div className="flightChart">
            <svg
              viewBox="0 0 300 62"
              preserveAspectRatio="none"
              role="img"
              aria-label="Độ cao dọc đường bay"
            >
              {[10, 30, 50].map((y) => (
                <path
                  key={y}
                  stroke="#36515e"
                  strokeDasharray="2 3"
                  d={"M0 " + y + "H300"}
                />
              ))}
              <polyline
                points={
                  "0,60 " +
                  current.d.sampledArc3D
                    .map((p, i) => [
                      (i * 300) / (current.d.sampledArc3D.length - 1),
                      60 - (p.altitudeM * 53) / current.d.peakAltitudeM,
                    ])
                    .join(" ") +
                  " 300,60"
                }
                fill="#30dbb51c"
                stroke="#59efce"
                strokeWidth="1.5"
              />
              <circle
                cx={current.phase.fraction * 300}
                cy={
                  60 -
                  (current.position.altitudeM * 53) / current.d.peakAltitudeM
                }
                r={4}
                fill="#fff"
              />
            </svg>
            <div>
              <strong>{number(current.position.altitudeM)} m</strong>
              <small>Độ cao</small>
            </div>
          </div>
          <div className="facts">
            {[
              ["Đường bay", number(current.d.flightDistanceKm) + " km"],
              ["Nhiệt độ", number(current.d.coldBoxTempC) + " °C"],
              ["Thời gian bay", number(current.d.flightDurationMin) + " phút"],
              ["Hạn giao", current.deadlineMin + " phút"],
            ].map(([t, v]) => (
              <div key={t}>
                <small>{t}</small>
                <b>{v}</b>
              </div>
            ))}
          </div>
          <small>
            {current.coords.lat.toFixed(5)}° B · {current.coords.lng.toFixed(5)}
            ° Đ · Tiết kiệm ước tính {number(current.d.slaMinutesSaved)} phút so
            với xe
          </small>
        </article>
      )}
      {van && (
        <article>
          <h3>
            {van.plate} · {van.isRerouted ? "Đổi tuyến" : "Tuyến tiêu chuẩn"}
          </h3>
          <p>{van.stopIds.map(stopName).join(" → ")}</p>
          {number(van.activeDistanceKm)} km · {number(van.speedKmh)} km/h ·{" "}
          {number(van.currentTempC)} °C
        </article>
      )}
      <div className="heading">
        <h2>Xe lạnh</h2>
        <small>{s.kpis.reroutedVansCount} xe đổi tuyến</small>
      </div>
      <div className="vehicles">
        {s.vans.map((v) => (
          <button
            key={v.vehicleId}
            className={id === v.vehicleId ? "on" : ""}
            onClick={() => choose(v.vehicleId)}
            onDoubleClick={()=>follow(v.vehicleId)}
          >
            {v.vehicleId}
            <small>{number(v.currentTempC)} °C</small>
          </button>
        ))}
      </div>
      <div className="heading">
        <h2>Nhật ký chuyến bay</h2>
        {current && (
          <button className={only ? "on" : ""} onClick={() => setOnly(!only)}>
            {only ? "Xem tất cả" : "Chỉ " + id}
          </button>
        )}
      </div>
      {events.map((e) => (
        <button className="evt" key={e.id+e.at} onClick={()=>seek(Math.max(0,e.at))} title="Tua đến thời điểm sự kiện">
          <time>{clock(e.at)}</time>
          <b>{e.id}</b>
          <span>
            {e.kind} · {e.location}
          </span>
        </button>
      ))}
      <footer>
        Mô phỏng theo phương án hiện tại. Nhật ký được tính lại khi đổi tuyến
        hoặc tua thời gian. Mỗi lượt đi chở một kiện đông lạnh 1,5 kg hoặc hàng
        mát 0,8 kg. Pin ước tính theo quãng đường và được thay tại bãi.
        <div>Long Ngo phát triển, Giấy phép MIT.</div>
      </footer>
    </aside>
  );
}
