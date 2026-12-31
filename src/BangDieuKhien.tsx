import { useState } from "react";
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
  stopName: (id: string) => string;
};
export function BangDieuKhien({ s, time, id, choose, seek, stopName }: Props) {
  const [only, setOnly] = useState(false);
  const rows = s.drones.map((d) =>
    flightStats(
      d,
      time,
      s.stops.find((a) => a.id === d.destination.stopId)!.slaMinutes,
    ),
  );
  const current = rows.find((a) => a.d.droneId === id);
  const total = rows.reduce((n, r) => n + r.completed, 0),
    late = rows.reduce((n, r) => n + (r.late ? r.completed : 0), 0);
  const events = rows
    .filter((r) => !only || !current || r === current)
    .flatMap((r) =>
      r.events.map((e) => ({
        ...e,
        location: stopName(r.d.destination.stopId),
      })),
    )
    .sort((a, b) => b.at - a.at)
    .slice(0, 12);
  const end = Math.max(3600, Math.ceil(time / 3600) * 3600);
  const van = s.vans.find((v) => v.vehicleId === id);
  return (
    <aside className="monitor">
      <div className="heading">
        <h1>Bảng điều khiển</h1>
        <strong>{clock(time)}</strong>
      </div>
      <div className="totals">
        {[
          ["Đang giao", rows.filter((r) => !r.phase.returning).length],
          ["Đã giao", total],
          ["Đúng hạn", total - late],
          ["Trễ hạn", late],
        ].map(([label, n]) => (
          <div key={label}>
            <small>{label}</small>
            <b>{n}</b>
          </div>
        ))}
      </div>
      <div className="scrub">
        <button onClick={() => seek(0)}>Về đầu</button>
        <input
          aria-label="Tua thời gian mô phỏng"
          type="range"
          min={0}
          max={end}
          value={Math.floor(time)}
          onChange={(e) => seek(+e.target.value)}
        />
        <small>{clock(end)}</small>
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
        <div className="evt" key={e.id + e.at}>
          <time>{clock(e.at)}</time>
          <b>{e.id}</b>
          <span>
            {e.kind} · {e.location}
          </span>
        </div>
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
