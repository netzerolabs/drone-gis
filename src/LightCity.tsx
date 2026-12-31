import { useEffect, useRef } from "react";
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

// Orthographic camera, with a cached city layer and a transparent moving fleet.
export function LightCity(props: Props) {
  const base = useRef<HTMLCanvasElement>(null),
    overlay = useRef<HTMLCanvasElement>(null);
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
      color: string,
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
    function paintCity({ s, l, sky, view }: Props) {
      const dark = sky === "STORM_MIDNIGHT",
        wet = dark || sky === "MONSOON_SQUALL",
        sunset = sky === "TWILIGHT_CLEAR";
      const gradient = bg.createLinearGradient(0, 0, 0, h);
      gradient.addColorStop(
        0,
        dark ? "#081126" : wet ? "#304963" : sunset ? "#a6696b" : "#749cb2",
      );
      gradient.addColorStop(0.5, dark ? "#102137" : "#294556");
      gradient.addColorStop(1, "#101f30");
      bg.fillStyle = gradient;
      bg.fillRect(0, 0, w, h);
      bg.lineJoin = "round";
      bg.lineCap = "round";
      for (let i = -112; i <= 112; i += 7) {
        path(
          bg,
          [
            { x: i, z: -112 },
            { x: i, z: 112 },
          ],
          "#aacada22",
          0.7,
        );
        path(
          bg,
          [
            { x: -112, z: i },
            { x: 112, z: i },
          ],
          "#aacada22",
          0.7,
        );
      }
      path(bg, s.riverPoints, "#548598", scale * 7.2);
      path(bg, s.riverPoints, dark ? "#0a314c" : "#176581", scale * 6.8);
      const nodes = new Map(s.nodes.map((n) => [n.id, n]));
      for (const e of s.edges) {
        const pts = [nodes.get(e.from)!, nodes.get(e.to)!];
        path(bg, pts, "#162636", scale * 0.95);
        path(bg, pts, "#9abcce66", 0.75);
      }
      const buildings = [...s.buildings].sort(
        (a, b) => (a.x - b.x) * si + (a.z - b.z) * co,
      );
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
          path(
            bg,
            wall,
            i % 2
              ? dark
                ? "#11233b"
                : "#2b485f"
              : dark
                ? "#1b3851"
                : sunset
                  ? "#996a61"
                  : "#52768a",
          );
          // Batch facade lines and omit subpixel detail on distant blocks.
          if (!tower && (scale < 7 || high < 3 || view !== "all")) continue;
          const step = tower ? 0.85 : 1.8;
          const [ax, ay] = project(corners[i]),
            [bx, by] = project(corners[j]);
          bg.beginPath();
          for (let y = 0.6; y < high - 0.25; y += step) {
            const dy = y * scale * rise;
            bg.moveTo(ax, ay - dy);
            bg.lineTo(bx, by - dy);
          }
          bg.strokeStyle = tower
            ? "#ffd998a6"
            : dark
              ? "#ffc48780"
              : "#a0d1dd50";
          bg.lineWidth = 0.9;
          bg.stroke();
        }
        path(
          bg,
          roof,
          tower ? "#9fd8df" : dark ? "#36516c" : sunset ? "#e7ae88" : "#86a8b4",
        );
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
        for (const v of s.vans) path(bg, v.waypointsXZ, v.color, 1.8);
        for (const d of s.drones) {
          bg.setLineDash([4, 5]);
          path(bg, d.sampledArc3D, d.color, 2.5);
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
    function draw(t: number) {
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
        paintCity(p);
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
        fg.fillRect(left - 31, top - 9, 62, 17);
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
      if (e.ctrlKey) {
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
    </div>
  );
}
