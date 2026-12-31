import { useEffect, useRef, useState } from "react";
import type { TwinOverlayLayers } from "./engines/saigonMonsoonSceneEngine";
import { flightPhase, roadPhase } from "./engines/missionTime";
import {
  sampleDroneArcAtProgress,
  samplePolylineXZAtProgress,
  type PointXZ,
  type UrbanTwinState,
} from "./engines/urbanDroneTwinEngine";

type Props = {
  s: UrbanTwinState;
  l: TwinOverlayLayers;
  clock: { current: number };
  id: string;
  sky: string;
  view: "all" | "tour" | "follow";
  choose: (id: string) => void;
  ground: (x: number, z: number) => void;
  reset: number;
};
type Point = PointXZ & { y?: number };
type XY = [number, number];
const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));

// Port of the supplied heightCol shader, normalized to relative model heights.
const ramp = [
  [153, 179, 247],
  [117, 158, 245],
  [77, 189, 204],
  [112, 204, 107],
  [255, 204, 61],
  [255, 117, 56],
  [237, 51, 102],
];
function heightColor(y: number, light: number) {
  const q = clamp(y / 3.2, 0, 5.999),
    i = Math.floor(q);
  return (
    "rgb(" +
    ramp[i]
      .map((v, k) => Math.round(light * (v + (ramp[i + 1][k] - v) * (q - i))))
      .join(",") +
    ")"
  );
}
// Orthographic camera, with a cached city layer and a transparent moving fleet.
export function LightCity(props: Props) {
  const base = useRef<HTMLCanvasElement>(null),
    overlay = useRef<HTMLCanvasElement>(null);
  const [scan, setScan] = useState(false),
    [split, setSplit] = useState(50);
  const control = useRef((_: number) => {}),
    compass = useRef<SVGSVGElement>(null);
  const mode = useRef({ scan, split });
  mode.current = { scan, split };
  const live = useRef(props);
  live.current = props;
  useEffect(() => {
    const surface = base.current!,
      canvas = overlay.current!;
    const bg = surface.getContext("2d", { alpha: false })!,
      fg = canvas.getContext("2d")!;
    let w = 0,
      h = 0,
      yaw = 0.55,
      pitch = 0.67,
      zoom = 1,
      scale = 1,
      cx = 0,
      cy = 0;
    let frame = 0,
      last = -100,
      dirty = true,
      previous = live.current,
      stamp = -1;
    let drag: {
      x: number;
      y: number;
      yaw: number;
      pitch: number;
      moved: boolean;
    } | null = null;
    let targets: { id: string; pt: XY }[] = [];
    let co = 1,
      si = 0,
      rise = 1,
      tilt = 0;
    function project({ x, z, y = 0 }: Point): XY {
      return [
        cx + scale * (co * x - si * z),
        cy + scale * ((si * x + co * z) * tilt - y * rise),
      ];
    }
    function path(
      c: CanvasRenderingContext2D,
      points: Point[],
      color: string | CanvasGradient,
      width = 0,
    ) {
      c.beginPath();
      for (const p of points) c.lineTo(...project(p));
      if (width) {
        c.strokeStyle = color;
        c.lineWidth = width;
        c.stroke();
      } else {
        c.fillStyle = color;
        c.fill();
      }
    }
    function paintCity({ s, l, sky, view, id }: Props, data = false) {
      const dark = sky === "STORM_MIDNIGHT",
        wet = dark || sky === "MONSOON_SQUALL",
        sunset = sky === "TWILIGHT_CLEAR";
      const gradient = bg.createLinearGradient(0, 0, 0, h);
      gradient.addColorStop(
        0,
        data
          ? "#1c3050"
          : dark
            ? "#162842"
            : wet
              ? "#5c7484"
              : sunset
                ? "#efa47e"
                : "#b3cbcd",
      );
      gradient.addColorStop(
        0.54,
        data
          ? "#101e32"
          : dark
            ? "#0d192c"
            : wet
              ? "#354955"
              : sunset
                ? "#825e60"
                : "#698680",
      );
      gradient.addColorStop(1, "#172c36");
      bg.fillStyle = gradient;
      bg.fillRect(0, 0, w, h);
      bg.lineJoin = "round";
      bg.lineCap = "round";
      path(bg, s.riverPoints, dark ? "#436083" : "#a9bcb4", scale * 7.35);
      path(
        bg,
        s.riverPoints,
        dark ? "#06233b" : sunset ? "#725a65" : "#27647a",
        scale * 6.9,
      );
      for (let k = 0; k < 24; k++) {
        bg.setLineDash([3 + (k % 5), 18 + k * 3]);
        path(
          bg,
          s.riverPoints.map((p) => ({ x: p.x + (k - 12) * 0.24, z: p.z })),
          sunset ? "#ffdfac75" : "#b0eef747",
          0.8,
        );
      }
      bg.setLineDash([]);
      const nodes = new Map(s.nodes.map((n) => [n.id, n]));
      for (const e of s.edges) {
        const pts = [nodes.get(e.from)!, nodes.get(e.to)!];
        path(bg, pts, dark ? "#203149" : "#a3aa9d", scale * 1.32);
        path(bg, pts, dark ? "#0b1826" : "#38464a", scale * 1.03);
        bg.setLineDash([3, 5]);
        path(bg, pts, "#9abcce66", 0.75);
        bg.setLineDash([]);
      }
      const buildings = [...s.buildings].sort(
        (a, b) => (a.x - b.x) * si + (a.z - b.z) * co,
      );
      // Project silhouettes on the ground before drawing the facades.
      for (const b of buildings) {
        const dx = b.height * (sunset ? -1 : 0.52),
          dz = b.height * 0.29,
          a = b.width / 2,
          d = b.depth / 2;
        const left = b.x - Math.sign(dx) * a,
          right = b.x + Math.sign(dx) * a;
        path(
          bg,
          [
            { x: left, z: b.z - d },
            { x: right, z: b.z - d },
            { x: right + dx, z: b.z - d + dz },
            { x: right + dx, z: b.z + d + dz },
            { x: left + dx, z: b.z + d + dz },
            { x: left, z: b.z + d },
          ],
          wet ? "#05172328" : "#08182650",
        );
        if (!data && view === "all") {
          const [tx, ty] = project({ x: b.x - a - 0.44, z: b.z + d });
          bg.fillStyle = dark ? "#143436" : "#355c4d";
          bg.beginPath();
          bg.arc(tx, ty, 0.49 * scale, 0, 7);
          bg.fill();
          bg.fillStyle = dark ? "#285050" : sunset ? "#b28e56" : "#73965e";
          bg.beginPath();
          bg.arc(tx - 0.1 * scale, ty - 0.19 * scale, 0.36 * scale, 0, 7);
          bg.fill();
        }
      }
      for (const b of buildings) {
        const x = b.x,
          z = b.z,
          a = b.width / 2,
          d = b.depth / 2,
          high = b.height;
        const [px, pz] = project(b);
        const radius = (a + d) * scale;
        if (
          px + radius < 0 ||
          px - radius > w ||
          pz + radius < 0 ||
          pz - radius - high * scale * rise > h
        )
          continue;
        const corners = [
          { x: x - a, z: z - d },
          { x: x + a, z: z - d },
          { x: x + a, z: z + d },
          { x: x - a, z: z + d },
        ];
        const roof = corners.map((p) => ({ ...p, y: high }));
        const tower = b.tier === "LANDMARK";
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4;
          if ([-co, si, co, -si][i] <= 0) continue;
          const wall = [corners[i], corners[j], roof[j], roof[i]];
          const shade = i % 2 === 1;
          const glass = bg.createLinearGradient(
            0,
            pz - high * scale * rise,
            0,
            pz,
          );
          glass.addColorStop(
            0,
            dark
              ? shade
                ? "#162c49"
                : "#274869"
              : sunset
                ? shade
                  ? "#654c64"
                  : "#f5bb8b"
                : wet
                  ? shade
                    ? "#344552"
                    : "#8599a2"
                  : shade
                    ? "#557181"
                    : tower
                      ? "#a8dfed"
                      : "#e4dbbf",
          );
          glass.addColorStop(
            1,
            dark ? "#07172a" : shade ? "#203347" : "#456171",
          );
          path(bg, wall, data ? heightColor(high, shade ? 0.58 : 0.84) : glass);
          // Batch facade lines and omit subpixel detail on distant blocks.
          if (!tower && (scale < 7 || high < 3 || view !== "all")) continue;
          const step = tower ? 0.47 : 0.84;
          bg.setLineDash([
            Math.max(1, scale * 0.22),
            Math.max(1, scale * 0.075),
          ]);
          const [ax, ay] = project(corners[i]),
            [bx, by] = project(corners[j]);
          bg.beginPath();
          for (let y = 0.6; y < high - 0.25; y += step) {
            const dy = y * scale * rise;
            bg.moveTo(ax, ay - dy);
            bg.lineTo(bx, by - dy);
          }
          bg.lineWidth = Math.min(3, scale * 0.16);
          bg.strokeStyle = data
            ? "#10294633"
            : dark
              ? "#ffd681a6"
              : shade
                ? "#add7e85c"
                : "#20395180";
          bg.stroke();
          bg.setLineDash([]);
          if (tower) {
            bg.beginPath();
            for (let k = 1; k < 9; k++) {
              const u = ax + ((bx - ax) * k) / 9,
                v = ay + ((by - ay) * k) / 9;
              bg.moveTo(u, v);
              bg.lineTo(u, v - high * scale * rise);
            }
            bg.strokeStyle = "#e4f8ff66";
            bg.lineWidth = 0.8;
            bg.stroke();
          }
        }
        path(
          bg,
          roof,
          data
            ? heightColor(high, 1)
            : tower
              ? "#9fd8df"
              : dark
                ? "#36516c"
                : sunset
                  ? "#e7ae88"
                  : wet
                    ? "#9aabb5"
                    : "#d0cebd",
        );
        if (scale > 6) {
          path(bg, [...roof, roof[0]], "#ffffff61", 0.8);
          path(
            bg,
            roof.map((r) => ({
              x: x + (r.x - x) * 0.48,
              z: z + (r.z - z) * 0.48,
              y: high + 0.05,
            })),
            "#21394b55",
          );
        }
        if (b.landmarkKind === "LANDMARK_81")
          path(
            bg,
            [
              { x, z, y: high },
              { x, z, y: high + 4 },
            ],
            "#e6faff",
            2,
          );
      }
      if (!data) {
        const haze = bg.createLinearGradient(0, 0, 0, h * 0.52);
        haze.addColorStop(
          0,
          dark ? "#263c6a80" : sunset ? "#ffbd9188" : "#dde9ed88",
        );
        haze.addColorStop(1, "#dde9ed00");
        bg.fillStyle = haze;
        bg.fillRect(0, 0, w, h * 0.52);
      }
      function area(p: PointXZ, r: number, color: string) {
        const [x, y] = project(p);
        bg.beginPath();
        bg.ellipse(x, y, r * scale, r * scale * tilt, 0, 0, 2 * Math.PI);
        bg.fillStyle = color + "42";
        bg.fill();
        bg.strokeStyle = color;
        bg.lineWidth = 1.6;
        bg.stroke();
      }
      if (l.droneGeofences)
        for (const z of s.noFlyZones) area(z, z.radiusUnits, "#ff6889");
      if (l.floodInundation)
        for (const z of s.hazards)
          area(
            z,
            z.radiusUnits,
            z.kind === "FLOOD_ZONE" ? "#3cafff" : "#ff9753",
          );
      if (l.cvrpRoutes) {
        for (const v of s.vans) {
          path(bg, v.waypointsXZ, "#071c2bbf", 4);
          path(bg, v.waypointsXZ, v.color, v.vehicleId === id ? 3 : 1.8);
        }
        for (const d of s.drones) {
          path(bg, d.sampledArc3D, "#071c2b99", 4);
          bg.setLineDash([6, 4]);
          path(bg, d.sampledArc3D, d.color, d.droneId === id ? 3.5 : 2.3);
          bg.setLineDash([]);
        }
      }
      for (const a of s.stops)
        area(a, 0.46, a.isCustom ? "#ffac58" : "#d7fff5");
      if (wet) {
        bg.strokeStyle = "#b2daef44";
        bg.beginPath();
        for (let i = 0; i < 260; i++) {
          const x = (i * 187.33) % w,
            y = (i * i * 7.13) % h;
          bg.moveTo(x, y);
          bg.lineTo(x - 3, y + 9);
        }
        bg.stroke();
      }
    }
    let priorMode = mode.current;
    control.current = (factor) => {
      if (factor === 0) {
        yaw = 0;
        pitch = 0.85;
        zoom = 1;
      } else zoom = clamp(zoom * factor, 0.55, 3);
      dirty = true;
    };
    function draw(t: number) {
      if (
        priorMode.scan !== mode.current.scan ||
        priorMode.split !== mode.current.split
      )
        dirty = true;
      priorMode = mode.current;
      const p = live.current,
        seconds = p.clock.current;
      if (previous.reset !== p.reset || previous.view !== p.view) {
        zoom = 1;
        yaw = 0.55;
        pitch = 0.67;
        dirty = true;
      }
      if (
        previous.s !== p.s ||
        previous.l !== p.l ||
        previous.sky !== p.sky ||
        previous.id !== p.id
      )
        dirty = true;
      previous = p;
      if (!dirty && seconds === stamp) return;
      stamp = seconds;
      const units = [
        ...p.s.vans.map((v) => ({
          id: v.vehicleId,
          color: v.color,
          air: false,
          pos: samplePolylineXZAtProgress(v.waypointsXZ, roadPhase(v, seconds)),
        })),
        ...p.s.drones.map((d) => ({
          id: d.droneId,
          color: d.color,
          air: true,
          pos: sampleDroneArcAtProgress(
            d.sampledArc3D,
            flightPhase(d, seconds).fraction,
          ),
        })),
      ];
      const tracked =
        p.view === "follow" ? units.find((u) => u.id === p.id) : null;
      if (p.view === "tour" && !drag) yaw = t * 0.00012;
      if (dirty || tracked || p.view === "tour") {
        co = Math.cos(yaw);
        si = Math.sin(yaw);
        tilt = Math.sin(pitch);
        rise = Math.cos(pitch);
        scale = Math.min(w / 76, h / 54) * zoom * (tracked ? 1.65 : 1);
        cx = w / 2;
        cy = h * 0.53;
        if (tracked) {
          const [x, y] = project(tracked.pos);
          cx += w / 2 - x;
          cy += h / 2 - y;
        }
        if (compass.current)
          compass.current.style.transform = "rotate(" + yaw + "rad)";
        paintCity(p);
        if (priorMode.scan) {
          bg.save();
          bg.beginPath();
          bg.rect(0, 0, (w * priorMode.split) / 100, h);
          bg.clip();
          paintCity(p, true);
          bg.restore();
        }
        dirty = false;
      }
      fg.clearRect(0, 0, w, h);
      targets = [];
      fg.font = "bold 11px Arial";
      fg.textAlign = "center";
      const labels: XY[] = [];
      for (const u of units) {
        const pt = project(u.pos),
          [x, y] = pt;
        if (x < -40 || y < -40 || x > w + 40 || y > h + 40) continue;
        targets.push({ id: u.id, pt });
        const selected = u.id === p.id;
        if (u.air) {
          path(fg, [{ x: u.pos.x, z: u.pos.z }, u.pos], "#b9fff9a0", 1);
        }
        fg.save();
        fg.translate(x, y);
        if (selected || (!u.air && p.l.thermalDrift)) {
          fg.fillStyle = selected ? "#60ffda42" : "#2cbeff66";
          fg.beginPath();
          fg.arc(0, 0, selected ? 16 : 12, 0, 7);
          fg.fill();
          fg.strokeStyle = "#9efce4";
          fg.stroke();
        }
        fg.rotate(yaw + u.pos.headingRad);
        fg.fillStyle = u.color;
        fg.strokeStyle = "#eaffff";
        fg.lineWidth = 1.4;
        if (u.air) {
          for (const dx of [-8, 8])
            for (const dy of [-6, 6]) {
              fg.beginPath();
              fg.moveTo(0, 0);
              fg.lineTo(dx, dy);
              fg.stroke();
              fg.beginPath();
              fg.arc(dx, dy, 4, 0, 7);
              fg.fill();
              fg.stroke();
            }
        }
        fg.fillRect(-4, -6, 8, 12);
        fg.strokeRect(-4, -6, 8, 12);
        fg.restore();
        const left = clamp(x, 34, w - 34);
        let top = Math.max(16, y - 26);
        while (
          labels.some(
            ([a, b]) => Math.abs(a - left) < 65 && Math.abs(b - top) < 18,
          )
        )
          top += 19;
        labels.push([left, top]);
        fg.fillStyle = selected ? "#73f5d1" : "#061725eb";
        fg.beginPath();
        fg.roundRect(left - 31, top - 9, 62, 17, 5);
        fg.fill();
        fg.strokeStyle = u.color;
        fg.lineWidth = 1;
        fg.stroke();
        fg.fillStyle = selected ? "#102f34" : "white";
        fg.fillText(u.id, left, top + 3);
        targets.push({ id: u.id, pt: [left, top] });
      }
    }
    function loop(now: number) {
      if (now - last >= (live.current.view === "all" ? 32 : 48)) {
        draw(now);
        last = now;
      }
      frame = requestAnimationFrame(loop);
    }
    const resize = new ResizeObserver(() => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      const ratio = Math.min(
        devicePixelRatio,
        1.25,
        Math.sqrt(1300000 / Math.max(1, w * h)),
      );
      for (const c of [surface, canvas]) {
        c.width = Math.round(w * ratio);
        c.height = Math.round(h * ratio);
        c.getContext("2d")!.scale(ratio, ratio);
      }
      dirty = true;
    });
    resize.observe(canvas);
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, yaw, pitch, moved: false };
    };
    canvas.onpointermove = (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) {
        drag.moved = true;
        yaw = drag.yaw + dx * 0.007;
        pitch = clamp(drag.pitch + dy * 0.005, 0.28, 1.32);
        dirty = true;
      }
    };
    canvas.onpointercancel = () => {
      drag = null;
    };
    canvas.onpointerup = (e) => {
      const click = drag && !drag.moved;
      drag = null;
      if (!click) return;
      const rect = canvas.getBoundingClientRect(),
        x = e.clientX - rect.left,
        y = e.clientY - rect.top;
      const hit = targets
        .reverse()
        .find((a) => Math.hypot(a.pt[0] - x, a.pt[1] - y) < 15);
      if (hit) {
        live.current.choose(hit.id);
        return;
      }
      const u = (x - cx) / scale,
        v = (y - cy) / scale / tilt;
      live.current.ground(co * u + si * v, co * v - si * u);
    };
    canvas.onwheel = (e) => {
      if (e.ctrlKey || (e.deltaMode === 0 && !e.shiftKey)) {
        e.preventDefault();
        zoom = clamp(zoom * Math.exp(-e.deltaY * 0.001), 0.55, 3);
        dirty = true;
      }
    };
    frame = requestAnimationFrame(loop);
    return () => {
      resize.disconnect();
      cancelAnimationFrame(frame);
      canvas.onpointerdown =
        canvas.onpointermove =
        canvas.onpointerup =
        canvas.onpointercancel =
        canvas.onwheel =
          null;
    };
  }, []);
  return (
    <div className="stage light">
      <canvas ref={base} aria-hidden="true" />
      <canvas ref={overlay} aria-label="Mô hình 3D nhẹ của đội vận tải" />
      {scan && (
        <>
          <div className="scanLine" style={{ left: split + "%" }}>
            <b>‹ ›</b>
          </div>
          <input
            className="splitRange"
            type="range"
            aria-label="Vạch quét chiều cao"
            min="0"
            max="100"
            value={split}
            onChange={(e) => setSplit(+e.target.value)}
          />
          <div className="scaleKey">
            Thấp <i /> Cao · tương đối
          </div>
        </>
      )}
      <div className="orbit">
        <button
          title="Đặt hướng Bắc"
          aria-label="Đặt hướng Bắc"
          disabled={props.view === "tour"}
          onClick={() => control.current(0)}
        >
          <svg ref={compass} viewBox="0 0 24 24">
            <path fill="#64ebce" d="M12 0 21 21 12 16Z" />
            <path fill="white" d="M12 0 3 21 12 16Z" />
          </svg>
        </button>
        <button aria-label="Phóng to" onClick={() => control.current(1.25)}>
          +
        </button>
        <button aria-label="Thu nhỏ" onClick={() => control.current(0.8)}>
          −
        </button>
        <button
          aria-pressed={scan}
          className={scan ? "on" : ""}
          title="So sánh chiều cao tương đối"
          onClick={() => setScan(!scan)}
        >
          Quét
        </button>
      </div>
    </div>
  );
}
