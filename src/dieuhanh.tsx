import { LightCity } from "./LightCity";
import "./dieuhanh.css";
import { BangDieuKhien } from "./BangDieuKhien";
import { flightStats } from "./engines/flightStats";
import { useState, useRef, useEffect, memo, lazy, Suspense, useMemo, useCallback } from "react";
import { SimulationTimeline } from "./SimulationTimeline";
import "./command.css";
import { createRoot } from "react-dom/client";
import type { SaigonMonsoonSceneController as Scene } from "./engines/saigonMonsoonSceneEngine";
import type { ProjectedCalloutPin } from "./graphics";
import {
  createInitialUrbanTwin,
  addHazardToUrbanTwin,
  applyMonsoonStormPreset,
  clearAllHazards,
  insertUrgentStopIntoUrbanTwin,
  urbanXZToLatLng,
  sampleDroneArcAtProgress,
  samplePolylineXZAtProgress,
  type UrbanTwinState,
  type PointXZ,
} from "./engines/urbanDroneTwinEngine";
import { flightPhase, roadPhase } from "./engines/missionTime";
import {
  DroneIcon,
  TruckIcon,
  LayersIcon,
  RotateCcwIcon,
  CloudStormIcon,
  MapPinPlusIcon,
  AlertTriangleIcon,
  CrosshairIcon,
  CompassTourIcon,
  SunIcon,
  DownloadIcon,
} from "./components/Icons";

const CityVR = lazy(() => import("./CityVR"));

const names = [
  "Kho lạnh Bến Thành",
  "Trạm trung chuyển Thủ Thiêm",
  "Phòng khám Bình Thạnh",
  "Trung tâm vắc xin Pasteur",
  "Kho thực phẩm Phú Mỹ Hưng",
  "Kho hàng không Tân Sơn Nhất",
  "Cảng lạnh Cát Lái",
  "Kho dược Quận 7",
  "Chợ thủy sản Chợ Lớn",
  "Bến sinh phẩm sông Sài Gòn",
];
const stopName = (id: string) =>
  names[Number(id.split("-")[1]) - 1] ?? "Điểm khẩn " + id.split("-").at(-1);
const weather = {
  DAWN_BREAK: "Bình minh",
  TWILIGHT_CLEAR: "Hoàng hôn",
  MONSOON_SQUALL: "Mưa giông",
  STORM_MIDNIGHT: "Đêm bão",
};
const layers = {
  cvrpRoutes: "Tuyến vận chuyển",
  floodInundation: "Vùng sự cố",
  droneGeofences: "Vùng cấm bay",
  thermalDrift: "Vùng nhiệt xe",
};
const actions = {
  flood: "Đặt vùng ngập",
  jam: "Đặt điểm ùn tắc",
  stop: "Thêm điểm giao khẩn",
};
const fmt = (n: number) =>
  n.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
const points = (p: readonly PointXZ[]) =>
  p.map((a) => [a.x, a.z].join(",")).join(" ");
type Layers = Record<keyof typeof layers, boolean>;
const Base = memo(function Base({ s, l }: { s: UrbanTwinState; l: Layers }) {
  const nodes = new Map(s.nodes.map((n) => [n.id, n]));
  return (
    <g strokeLinejoin="round">
      {s.buildings.map((b) => (
        <rect
          key={b.id}
          x={b.x - b.width / 2}
          y={b.z - b.depth / 2}
          width={b.width}
          height={b.depth}
          fill="#253846"
        />
      ))}
      <polyline
        points={points(s.riverPoints)}
        fill="none"
        stroke="#165575"
        strokeWidth="7"
      />
      {s.edges.map((e) => (
        <polyline
          key={e.id}
          points={points([nodes.get(e.from)!, nodes.get(e.to)!])}
          fill="none"
          stroke="#455869"
          strokeWidth=".72"
        />
      ))}
      {l.droneGeofences &&
        s.noFlyZones.map((n) => (
          <circle
            key={n.id}
            cx={n.x}
            cy={n.z}
            r={n.radiusUnits}
            fill="#ff486923"
            stroke="#ff8291"
            strokeWidth=".21"
            strokeDasharray=".7 .4"
          />
        ))}
      {l.cvrpRoutes && [
        ...s.vans.map((v) => (
          <polyline
            key={v.vehicleId}
            points={points(v.waypointsXZ)}
            stroke={v.color}
            strokeWidth=".31"
            fill="none"
          />
        )),
        ...s.drones.map((d) => (
          <polyline
            key={d.droneId}
            points={points(d.sampledArc3D)}
            stroke={d.color}
            strokeDasharray="1 .5"
            strokeWidth=".45"
            fill="none"
          />
        )),
      ]}
      {l.floodInundation &&
        s.hazards.map((h) => (
          <circle
            key={h.id}
            cx={h.x}
            cy={h.z}
            r={h.radiusUnits}
            fill={h.kind === "FLOOD_ZONE" ? "#258aff66" : "#ff8a1366"}
            stroke="#fff"
            strokeWidth=".16"
          />
        ))}
      {s.stops.map((a) => (
        <circle
          key={a.id}
          cx={a.x}
          cy={a.z}
          r=".83"
          strokeWidth=".32"
          stroke="#fff"
          fill={a.isCustom ? "#ff761c" : "#0c2438"}
        >
          <title>{stopName(a.id)}</title>
        </circle>
      ))}
      {[
        [-21, -34, "TÂN SƠN NHẤT"],
        [22, -23, "BÌNH THẠNH"],
        [-9, -5, "QUẬN 1"],
        [24, 6, "THỦ THIÊM"],
        [5, 34, "QUẬN 7"],
        [-24, 20, "CHỢ LỚN"],
      ].map(([x, y, t]) => (
        <text
          key={t}
          x={x}
          y={y}
          fill="#cfdfec"
          fontSize="2.1"
          textAnchor="middle"
          stroke="#0e1c28"
          strokeWidth=".55"
          paintOrder="stroke"
        >
          {t}
        </text>
      ))}
    </g>
  );
});

function App() {
  const [dashboard, showDashboard] = useState(location.hash === "#dashboard");
  const [realCity, showRealCity] = useState(false);
  const [vr, showVR] = useState(false);
  const [panelWidth,setPanelWidth]=useState(()=>Math.min(440,Math.max(360,window.innerWidth*.3)));
  const [collapsed,setCollapsed]=useState(false), [sheet,setSheet]=useState<15|45|90>(45);
  const resizePanel=useRef<{x:number;w:number}|null>(null), sheetDrag=useRef<number|null>(null);
  useEffect(() => {
    const sync = () => showDashboard(location.hash === "#dashboard");
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  function seek(t: number,pause=true) {
    clock.current = Math.max(0,t);
    tick(clock.current);
    if(pause)play(false);
  }

  const [s, set] = useState(createInitialUrbanTwin),
    [id, pick] = useState("DRN-01"),
    [map, showMap] = useState(false),
    [resetView, resetLight] = useState(0),
    [loading, setLoading] = useState(false),
    [sceneType, setSceneType] = useState<typeof Scene | null>(null),
    [fail, error] = useState(false);
  const [run, play] = useState(true),
    [rate, speed] = useState(1),
    [time, tick] = useState(0),
    [sky, change] = useState<keyof typeof weather>("DAWN_BREAK");
  const [view, look] = useState<"all" | "follow" | "tour">("all"),
    [menu, open] = useState(""),
    [tool, arm] = useState<keyof typeof actions | null>(null);
  const [l, toggle] = useState<Layers>({
    cvrpRoutes: true,
    floodInundation: true,
    droneGeofences: false,
    thermalDrift: false,
  });
  const [pins, project] = useState<ProjectedCalloutPin[]>([]),
    [notice, report] = useState("");
  const host = useRef<HTMLDivElement>(null),
    scene = useRef<Scene | null>(null),
    clock = useRef(0);
  const request = useRef(0);
  function lightMode() {
    request.current++;
    setLoading(false);
    setSceneType(null);
    project([]);
    showMap(false);
    look("all");
    resetLight((v) => v + 1);
  }
  async function open3D() {
    look("all");
    if (scene.current) {
      showMap(false);
      return;
    }
    const ticket = ++request.current;
    setLoading(true);
    error(false);
    try {
      const mod = await import("./engines/saigonMonsoonSceneEngine");
      if (ticket !== request.current) return;
      setSceneType(() => mod.SaigonMonsoonSceneController);
      showMap(false);
    } catch {
      if (ticket === request.current) {
        setLoading(false);
        report("Không tải được cảnh 3D. Đang giữ chế độ 3D nhẹ.");
      }
    }
  }
  const choose=useCallback((key:string)=>{
    pick(key);look(v=>v==="follow"?"all":v);arm(null);open("");
  },[]);
  const follow=useCallback((key:string)=>{
    pick(key);look("follow");arm(null);open("");
  },[]);
  const cancelFollow=useCallback(()=>look("all"),[]);
  const lastPicked=useRef({key:"",at:0});
  useEffect(()=>{
    const esc=(e:KeyboardEvent)=>{if(e.key==="Escape"){look("all");arm(null);open("")}};
    window.addEventListener("keydown",esc);return()=>window.removeEventListener("keydown",esc)
  },[]);
  const handlers=useRef({ground,choose});
  handlers.current={ground,choose};
  function ground(x: number, z: number) {
    if (!tool) return;
    if (tool === "stop") {
      const r = insertUrgentStopIntoUrbanTwin(s, { x, z });
      set(r.state);
      report("Đã giao điểm khẩn cho " + r.assignedVehicleId);
    } else {
      set(
        addHazardToUrbanTwin(s, {
          x,
          z,
          kind: tool === "jam" ? "TRAFFIC_JAM" : "FLOOD_ZONE",
          createdAtSec: Math.floor(clock.current),
        }),
      );
      report(tool === "jam" ? "Đã thêm điểm ùn tắc" : "Đã thêm vùng ngập");
    }
    arm(null);
  }
  useEffect(() => {
    if (notice) {
      const n = setTimeout(() => report(""), 4200);
      return () => clearTimeout(n);
    }
  }, [notice, s]);
  useEffect(() => {
    if (!sceneType || fail || map) return;
    const el = host.current!;
    try {
      const c = new sceneType(el, s, {
        onUnitPicked: (_,key)=>{const now=performance.now();if(lastPicked.current.key===key&&now-lastPicked.current.at<400)follow(key);else handlers.current.choose(key);lastPicked.current={key,at:now}},
        onGroundClicked: (x, z) => handlers.current.ground(x, z),
        onHoverChanged: (key) => (el.style.cursor = key ? "pointer" : "grab"),
        onTourStateChanged: (t) => {
          if (!t.active) look((v) => (v === "tour" ? "all" : v));
        },
        onTelemetryTick: (p) => project(p.calloutPins),
      });
      scene.current = c;
      setLoading(false);
      c.syncMissionTime(() => clock.current);
      const lost = () => {
        error(true);
        lightMode();
      };
      const canvas = c.runtime.renderer.domElement;
      canvas.addEventListener("webglcontextlost", lost);
      return () => {
        canvas.removeEventListener("webglcontextlost", lost);
        scene.current = null;
        c.dispose();
        el.replaceChildren();
      };
    } catch (e) {
      console.warn("Không khởi tạo được WebGL 2", e);
      setLoading(false);
      el.replaceChildren();
      error(true);
      lightMode();
    }
  }, [fail, sceneType, map]);
  useEffect(() => {
    if (!run) {
      tick(clock.current);
      return;
    }
    let last = performance.now(),
      frame = 0,
      draw = 0;
    function next(now: number) {
      clock.current += document.hidden ? 0 : Math.min(.25,Math.max(0,(now-last)/1000))*rate;
      last = now;
      if (!document.hidden && now - draw >= 100) {
        tick(clock.current);
        draw = now;
      }
      frame = requestAnimationFrame(next);
    }
    frame = requestAnimationFrame(next);
    return () => cancelAnimationFrame(frame);
  }, [run, rate, map]);
  useEffect(() => {
    scene.current?.updateTwinState(s);
  }, [s, sceneType]);
  useEffect(() => {
    scene.current?.setOverlays(l);
  }, [l, s, sceneType]);
  useEffect(() => {
    scene.current?.setWeatherPreset(sky);
  }, [sky, sceneType]);
  useEffect(() => {
    scene.current?.setSimulationMotion(run, rate);
  }, [run, rate, map, sceneType]);
  const air = s.drones.find((d) => d.droneId === id),
    van = s.vans.find((v) => v.vehicleId === id);
  useEffect(() => {
    const c = scene.current;
    if (!c || map) return;
    c.setFollowedUnit(air ? "DRONE" : "VAN", id);
    if(view==="tour")c.setTourActive(true);
    else{c.setTourActive(false);c.setCameraMode(view==="all"?"ISOMETRIC":air?"DRONE_FOLLOW":"STREET_CHASE");c.setSelectedUnit(id);}
  }, [view, id, map, sceneType]);
  const fleet = [
    ...s.drones.map((d) => {
      const f = flightPhase(d, time);
      return {
        key: d.droneId,
        pos: sampleDroneArcAtProgress(d.sampledArc3D, f.fraction),
        temp: d.coldBoxTempC,
        km: d.flightDistanceKm,
        velocity: d.cruiseSpeedKmh,
        color: d.color,
        flight: true,
      };
    }),
    ...s.vans.map((v) => ({
      key: v.vehicleId,
      pos: {
        ...samplePolylineXZAtProgress(v.waypointsXZ, roadPhase(v, time)),
        altitudeM: 0,
      },
      temp: v.currentTempC,
      km: v.activeDistanceKm,
      velocity: v.speedKmh,
      color: v.color,
      flight: false,
    })),
  ];
  const unit = fleet.find((u) => u.key === id)!,
    coord = urbanXZToLatLng(unit.pos),
    phase = air ? flightPhase(air, time) : null;
  const k = s.kpis;
  function reset() {
    clock.current = 0;
    tick(0);
    set(createInitialUrbanTwin());
    change("DAWN_BREAK");
    arm(null);
    pick("DRN-01");
    open("");
    look("all");
    resetLight((v) => v + 1);
    scene.current?.resetCamera();
    report("Đã đặt lại kịch bản");
  }
  const eventSecond=Math.floor(time);
  const timelineEvents=useMemo(()=>[...s.hazards.map(h=>({at:h.createdAtSec,label:h.label})),
    ...s.drones.flatMap(d=>flightStats(d,eventSecond,s.stops.find(a=>a.id===d.destination.stopId)?.slaMinutes??0).events.filter(e=>e.at>=0&&e.delivered).map(e=>({at:e.at,label:e.id+" · "+e.kind})))], [s,eventSecond]);
  function togglePanel(){setCollapsed(v=>!v);setSheet(45)}
  function exportData() {
    const rows = fleet.map((u) => {
      const p = urbanXZToLatLng(u.pos);
      return [
        u.key,
        Math.floor(time),
        p.lat,
        p.lng,
        u.pos.altitudeM.toFixed(1),
        u.temp,
        u.km,
      ];
    });
    const blob = new Blob(
      [
        "\ufeffMã phương tiện,Giây mô phỏng,Vĩ độ mô phỏng,Kinh độ mô phỏng,Cao độ (m),Nhiệt độ (°C),Chiều dài tuyến (km)\r\n" +
          rows.map((row) => row.join(",")).join("\r\n"),
      ],
      { type: "text/csv;charset=utf-8" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "du-lieu-mo-phong.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function openRealCity() {
    // Keep the synthetic simulation state, but release its renderers while
    // displaying the original city dataset. Its coordinate frame is independent.
    play(false);
    lightMode();
    showRealCity(true);
  }
  function openVR() {
    play(false);
    lightMode();
    showRealCity(false);
    showVR(true);
  }
  function leaveVR(mode: "3D" | "2D" | "HD" | "Dashboard") {
    showVR(false);
    if (mode === "Dashboard") { location.hash = "#dashboard"; return; }
    if (mode === "2D") { request.current++; setLoading(false); setSceneType(null); project([]); showMap(true); look("all"); }
    else if (mode === "HD") void open3D();
    else lightMode();
  }
  if (vr) {
    return (
      <main className="city-source">
        <header>
          <div className="brand"><DroneIcon /> Drone GIS</div>
          <strong>TP.HCM · VR Drone</strong>
          <div className="group">
            <button onClick={() => leaveVR("3D")}>3D</button>
            <button onClick={() => leaveVR("2D")}>2D</button>
            <button onClick={() => leaveVR("HD")}>HD</button>
            <button className="on" aria-pressed="true">VR</button>
          </div>
          <button onClick={() => leaveVR("Dashboard")}>Dashboard</button>
        </header>
        <div className="city-source-note">Dữ liệu bản đồ gốc TP.HCM · Tour drone độc lập, không phải tuyến bay thật · Đồng hồ Dashboard đang tạm dừng.</div>
        <Suspense fallback={<div role="status" style={{padding:20}}>Đang mở VR…</div>}><CityVR /></Suspense>
      </main>
    );
  }
  if (realCity) {
    return (
      <main className="city-source">
        <header>
          <div className="brand"><DroneIcon /> Drone GIS</div>
          <strong>TP.HCM · Bản đồ 3D gốc</strong>
          <button onClick={() => { showRealCity(false); location.hash = "#mo-phong"; }}>Mô phỏng</button>
          <button onClick={() => { showRealCity(false); location.hash = "#dashboard"; }}>Dashboard</button>
        </header>
        <div className="city-source-note">176.831 khối nhà · 15 công trình nổi bật · Dữ liệu tham chiếu, không đồng nhất hệ tọa độ tuyến mô phỏng. Mô phỏng đang tạm dừng.</div>
        <iframe title="Bản đồ 3D TP.HCM gốc" src="./city3d/index.html" />
      </main>
    );
  }
  return (
    <main className={"command-center "+(dashboard?"overview ":"")+(collapsed?"panel-closed":"")} style={{"--panel-width":panelWidth+"px","--sheet-height":sheet+"%"} as React.CSSProperties}>
      <header>
        <div className="brand">
          <DroneIcon />
          Drone GIS
        </div>
        <span className="place">TP. Hồ Chí Minh</span>
        <nav>
          <a href="#mo-phong" aria-current={!dashboard ? "page" : undefined}>
            Mô phỏng
          </a>
          <a href="#dashboard" aria-current={dashboard ? "page" : undefined}>
            Bảng điều khiển
          </a>
        </nav>
        <div className={run ? "status" : "status paused"}>
          {run ? "Đang mô phỏng" : "Tạm dừng"}
        </div>
        <button onClick={togglePanel} aria-label={collapsed?"Mở bảng điều khiển":"Thu gọn bảng điều khiển"}>{collapsed?"Mở bảng":"Thu gọn"}</button>
        <button onClick={exportData} aria-label="Xuất dữ liệu CSV">
          <DownloadIcon />
          <span>Xuất dữ liệu</span>
        </button>
      </header>
      <section>
        <div className="stage" ref={host} hidden={map || !sceneType} />
        {!map && !sceneType && (
          <LightCity
            s={s}
            l={l}
            sky={sky}
            clock={clock}
            view={view}
            reset={resetView}
            id={id}
            choose={choose}
            follow={follow}
            cancelFollow={cancelFollow}
            running={run}
            ground={ground}
          />
        )}
        {map ? (
          <svg
            className="map"
            viewBox="-51 -51 102 102"
            onClick={(e) => {
              const a = e.currentTarget,
                p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                  a.getScreenCTM()!.inverse(),
                );
              if (Math.abs(p.x) <= 48 && Math.abs(p.y) <= 48) ground(p.x, p.y);
              else if (tool) report("Chọn vị trí bên trong sơ đồ");
            }}
          >
            <Base s={s} l={l} />
            {fleet.map((u) => (
              <g
                key={u.key}
                transform={"translate(" + u.pos.x + " " + u.pos.z + ")"}
                style={{ cursor: "pointer" }}
                onClick={(e) => {
                  if (!tool) {
                    e.stopPropagation();
                    choose(u.key);
                  }
                }}
              >
                {!u.flight && l.thermalDrift && (
                  <circle r="4" fill="#18ceff44" />
                )}
                <circle
                  r={u.key === id ? 1.85 : 1.25}
                  fill={u.color}
                  stroke="white"
                  strokeWidth=".34"
                />
                <text
                  y="-2.4"
                  fontSize="2.1"
                  fontWeight="bold"
                  fill="white"
                  stroke="#091521"
                  strokeWidth=".6"
                  paintOrder="stroke"
                  textAnchor="middle"
                >
                  {u.key}
                </text>
              </g>
            ))}
          </svg>
        ) : (
          pins.map((p) => (
            <span
              key={p.id}
              className="pin"
              style={{ left: p.anchorX, top: p.anchorY }}
            >
              {p.id}
            </span>
          ))
        )}
        <div className="toolbar">
          <div className="group">
            <button
              aria-pressed={!map && !sceneType}
              className={!map && !sceneType ? "on" : ""}
              onClick={lightMode}
            >
              3D
            </button>
            <button
              className={map ? "on" : ""}
              onClick={() => {
                request.current++;
                setLoading(false);
                setSceneType(null);
                project([]);
                showMap(true);
                look("all");
              }}
            >
              2D
            </button>
            <button
              aria-pressed={!!sceneType}
              className={sceneType ? "on" : ""}
              disabled={loading || fail}
              title="Cảnh chi tiết WebGL 2"
              onClick={() => void open3D()}
            >
              HD
            </button>
          </div>
          <div className="group urban-group" aria-label="Đô thị TP.HCM">
            <button onClick={openVR} title="Mô phỏng drone VR trên dữ liệu gốc TP.HCM">VR</button>
            <button onClick={openRealCity} title="Mở bản đồ dữ liệu gốc TP.HCM">3D gốc</button>
          </div>
          {!map && (
            <label>
              <SunIcon />
              <select
                aria-label="Thời tiết"
                value={sky}
                onChange={(e) => change(e.target.value as keyof typeof weather)}
              >
                {Object.entries(weather).map(([key, v]) => (
                  <option key={key} value={key}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            className={menu === "layers" ? "on" : ""}
            onClick={() => open(menu === "layers" ? "" : "layers")}
          >
            <LayersIcon />
            Lớp
          </button>
          <label className="vehicle-search"><select aria-label="Tìm phương tiện" value={id} onChange={e=>choose(e.target.value)}>
            {fleet.map(u=><option key={u.key} value={u.key}>{u.key}</option>)}
          </select></label>
          <button
            className={menu === "events" || tool ? "on" : ""}
            onClick={() => open(menu === "events" ? "" : "events")}
          >
            <AlertTriangleIcon />
            Kịch bản
          </button>
        </div>
        {menu && (
          <div className="popup">
            {menu === "layers" ? (
              <>
                {!map && (
                  <button
                    disabled={loading || fail}
                    onClick={() => {
                      open("");
                      if (sceneType) lightMode();
                      else open3D();
                    }}
                  >
                    {sceneType
                      ? "Dùng 3D nhẹ"
                      : fail
                        ? "WebGL 2 không khả dụng"
                        : "Mở 3D chi tiết (WebGL)"}
                  </button>
                )}
                {(Object.keys(layers) as (keyof Layers)[]).map((key) => (
                  <label key={key}>
                    <input
                      type="checkbox"
                      checked={l[key]}
                      onChange={() => toggle({ ...l, [key]: !l[key] })}
                    />
                    {layers[key]}
                  </label>
                ))}
              </>
            ) : (
              <>
                {(Object.keys(actions) as (keyof typeof actions)[]).map(
                  (key) => (
                    <button
                      key={key}
                      onClick={() => {
                        arm(key);
                        open("");
                        look("all");
                        toggle({ ...l, floodInundation: true });
                      }}
                    >
                      <MapPinPlusIcon />
                      {actions[key]}
                    </button>
                  ),
                )}
                <button
                  onClick={() => {
                    set(applyMonsoonStormPreset(s));
                    toggle({ ...l, floodInundation: true });
                    change("MONSOON_SQUALL");
                    open("");
                    arm(null);
                    report("Đã áp dụng kịch bản mưa ngập");
                  }}
                >
                  <CloudStormIcon />
                  Mưa ngập diện rộng
                </button>
                <button
                  onClick={() => {
                    set(clearAllHazards(s));
                    change("DAWN_BREAK");
                    open("");
                    arm(null);
                    report("Đã xóa các vùng sự cố");
                  }}
                >
                  Xóa sự cố
                </button>
                <button onClick={reset}>
                  <RotateCcwIcon />
                  Đặt lại kịch bản
                </button>
              </>
            )}
          </div>
        )}
        {(tool || notice) && (
          <button
            className="notice"
            role="status"
            onClick={() => {
              arm(null);
              report("");
            }}
          >
            {tool
              ? actions[tool] + " · Chọn vị trí trên bản đồ · Hủy"
              : notice + " ×"}
          </button>
        )}
        {!map&&view==="follow"&&<button className="mini-map" title="Trở về toàn cảnh" onClick={()=>{look("all");resetLight(v=>v+1)}}>
          <svg viewBox="-51 -51 102 102" aria-label="Bản đồ định vị mô phỏng">
            <Base s={s} l={l}/>
            <circle cx={unit.pos.x} cy={unit.pos.z} r="3.2" fill="#2dd4bf" stroke="#fff" strokeWidth=".7"/>
          </svg><small>{id} · Toàn cảnh</small></button>}
        <div className="bottom">
          <div className="caption">
            {loading
              ? "Đang tải cảnh chi tiết…"
              : fail && !map
                ? "WebGL 2 không khả dụng · Đang dùng 3D nhẹ"
                : map
                  ? "Sơ đồ mô phỏng · Bắc ở trên"
                  : view === "all"
                    ? sceneType
                      ? "3D chi tiết · Kéo để xoay"
                      : "Kéo để xoay · Cuộn để thu phóng"
                    : view === "tour"
                      ? "Đang tham quan thành phố"
                      : "Theo sát " + id}
          </div>
          {!map&&<div className="transport camera-controls" aria-label="Camera">
            <button aria-label="Toàn cảnh" className={view==="all"?"on":""} onClick={()=>{look("all");resetLight(v=>v+1);scene.current?.resetCamera()}}><CrosshairIcon/><span>Toàn cảnh</span></button>
            <button aria-label="Theo sát" className={view==="follow"?"on":""} onClick={()=>view==="follow"?cancelFollow():follow(id)}><DroneIcon/><span>Theo sát</span></button>
            <button aria-label="Tham quan" className={view==="tour"?"on":""} onClick={()=>look(view==="tour"?"all":"tour")}><CompassTourIcon/><span>Tham quan</span></button>
          </div>}
        </div>
      </section>
      {!collapsed&&<div className="command-panel">
        <div className="panel-resize" role="separator" tabIndex={0} aria-label="Thay đổi chiều rộng bảng điều khiển" aria-orientation="vertical"
          onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);resizePanel.current={x:e.clientX,w:panelWidth}}}
          onPointerMove={e=>{const p=resizePanel.current;if(p)setPanelWidth(Math.min(640,Math.max(340,p.w+p.x-e.clientX)))}}
          onPointerUp={()=>{resizePanel.current=null}} onPointerCancel={()=>{resizePanel.current=null}}
          onKeyDown={e=>{if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();setPanelWidth(v=>Math.min(640,Math.max(340,v+(e.key==="ArrowLeft"?20:-20))))}}}/>
        <div className="sheet-handle" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);sheetDrag.current=e.clientY}} onPointerUp={e=>{if(sheetDrag.current!==null){const dy=e.clientY-sheetDrag.current;sheetDrag.current=null;if(Math.abs(dy)>20)setSheet(v=>dy<0?(v===15?45:90):(v===90?45:15))}}}>
          <div className="sheet-grip"/><div className="sheet-options">{([15,45,90] as const).map(n=><button key={n} aria-pressed={sheet===n} className={sheet===n?"on":""} onClick={()=>setSheet(n)}>{n===15?"KPI":n===45?"Đội xe":"Chi tiết"}</button>)}</div>
        </div>
      {dashboard ? (
        <BangDieuKhien
          s={s}
          id={id}
          choose={choose}
          time={time}
          seek={seek}
          follow={follow}
          stopName={stopName}
        />
      ) : (
        <aside>
          <div className="heading">
            <h1>Điều hành vận tải</h1>
            <small>{k.totalActiveUnits} phương tiện</small>
          </div>
          <div className="summary">
            {[
              ["Điểm giao", s.stops.length],
              ["Sự cố", s.hazards.length],
              ["Xe đổi tuyến", k.reroutedVansCount],
            ].map(([t, v]) => (
              <div key={t}>
                <small>{t}</small>
                <b>{v}</b>
              </div>
            ))}
          </div>
          <h2>Đội phương tiện</h2>
          <div className="fleet">
            {fleet.map((u) => (
              <button
                key={u.key}
                className={id === u.key ? "on" : ""}
                onClick={() => choose(u.key)}
                style={{ borderLeftColor: u.color }}
              >
                {u.flight ? <DroneIcon /> : <TruckIcon />}
                {u.key}
              </button>
            ))}
          </div>
          <article>
            <div className="heading">
              <h3>
                {air ? "Máy bay" : "Xe lạnh"} · {id}
              </h3>
              {air ? (
                <b>Pin ước tính {flightStats(air, time, 0).battery}%</b>
              ) : (
                <b>{van!.plate.slice(3)}</b>
              )}
            </div>
            <p>
              {air
                ? air.status === "URGENT_AIR_DROP"
                  ? "Giao khẩn"
                  : air.status === "FLOOD_AIR_BYPASS"
                    ? "Bay tránh ngập"
                    : "Chuyển phát nhanh"
                : van!.isRerouted
                  ? "Đã đổi tuyến"
                  : "Tuyến tiêu chuẩn"}{" "}
              · {unit.temp < 0 ? "Đông lạnh" : "Bảo quản mát"}
            </p>
            {air && phase ? (
              <>
                <div className="route">
                  {air.origin.x === 0 ? "Bãi đáp Quận 1" : "Bãi đáp Bình Thạnh"}{" "}
                  {phase.returning ? "←" : "→"}{" "}
                  {stopName(air.destination.stopId)}
                </div>
                <svg
                  className="profile"
                  viewBox="0 0 280 68"
                  aria-label="Mặt cắt độ cao đường bay"
                >
                  <defs>
                    <linearGradient id="shade" x2="0" y2="1">
                      <stop stopColor="#30e6c2" stopOpacity=".36" />
                      <stop offset="1" stopColor="#30e6c2" stopOpacity=".01" />
                    </linearGradient>
                  </defs>
                  {[16, 38, 60].map((y) => (
                    <path
                      key={y}
                      d={"M4 " + y + " h272"}
                      stroke="#31505e"
                      strokeDasharray="3 4"
                    />
                  ))}
                  <polyline
                    points={
                      "4,64 " +
                      air.sampledArc3D
                        .map((p, i) => [
                          4 + (i * 272) / (air.sampledArc3D.length - 1),
                          62 - (p.altitudeM * 51) / air.peakAltitudeM,
                        ])
                        .join(" ") +
                      " 276,64"
                    }
                    fill="url(#shade)"
                    stroke="#46e8c5"
                    strokeWidth="1.6"
                  />
                  <circle
                    cx={4 + 272 * phase.fraction}
                    cy={62 - (unit.pos.altitudeM * 51) / air.peakAltitudeM}
                    r="4"
                    fill="#fff"
                    stroke="#18d4ab"
                    strokeWidth="2"
                  />
                </svg>
                <small>
                  {phase.returning ? "Lượt về" : "Lượt đi"} · Độ cao tối đa{" "}
                  {fmt(air.peakAltitudeM)} m
                </small>
              </>
            ) : (
              <div className="route">
                {van!.stopIds.map(stopName).join(" → ")}
              </div>
            )}
            <div className="metrics">
              {[
                ["Hành trình", fmt(unit.km) + " km"],
                ["Nhiệt độ", fmt(unit.temp) + " °C"],
                [
                  air ? "Tốc độ bay định mức" : "Tốc độ xe",
                  fmt(unit.velocity) + " km/h",
                ],
                air
                  ? ["Độ cao", fmt(unit.pos.altitudeM) + " m"]
                  : ["Đi vòng", fmt(van!.detourKm) + " km"],
              ].map(([t, v]) => (
                <div key={t}>
                  <small>{t}</small>
                  <strong>{v}</strong>
                </div>
              ))}
            </div>
            <button className="detail-follow" onClick={()=>follow(id)}>Theo sát {id}</button>
            <small>
              Vị trí mô phỏng · {coord.lat.toFixed(5)}° B,{" "}
              {coord.lng.toFixed(5)}° Đ
            </small>
          </article>
          <footer>
            Dữ liệu và địa hình giả lập, chỉ dùng để minh họa. Long Ngo phát
            triển, Giấy phép MIT.
          </footer>
        </aside>
      )}</div>}
      <SimulationTimeline time={time} run={run} rate={rate} play={play} speed={speed} seek={seek} events={timelineEvents}/>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
