import { flightPhase } from "./missionTime";
import {
  sampleDroneArcAtProgress,
  urbanXZToLatLng,
  type UrbanDroneMission,
} from "./urbanDroneTwinEngine";

// One parcel per outbound leg. A battery swap starts the next round trip.
export function flightStats(
  d: UrbanDroneMission,
  seconds: number,
  deadlineMin: number,
) {
  const leg = Math.max(1, d.flightDurationMin * 60);
  const phase = flightPhase(d, seconds);
  const elapsed = d.phaseOffset + seconds / leg;
  const cycle = Math.floor(elapsed / 2);
  const progress = elapsed % 2;
  const completed = cycle + Number(phase.returning);
  const position = sampleDroneArcAtProgress(d.sampledArc3D, phase.fraction);
  const battery = Math.max(
    0,
    Math.round(100 - (100 - d.batterySocPct) * progress),
  );
  const duration = leg * (1 - (progress % 1));
  const events = [];
  for (
    let i = Math.floor(elapsed);
    i >= Math.max(0, Math.floor(elapsed) - 11);
    i--
  ) {
    events.push({
      at: (i - d.phaseOffset) * leg,
      id: d.droneId,
      kind:
        i % 2
          ? "Giao hàng"
          : i === 0
            ? "Đang giao khi bắt đầu"
            : "Về bãi, thay pin và nhận hàng",
      delivered: i % 2 === 1,
      trip: Math.floor(i / 2) + 1,
    });
  }
  return {
    d,
    position,
    coords: urbanXZToLatLng(position),
    phase,
    battery,
    completed,
    events,
    deadlineMin,
    late: leg > deadlineMin * 60,
    trip: cycle + 1,
    remaining: duration,
    percent: 100 * (progress % 1),
    kg: phase.returning ? 0 : d.coldChainClass === "FROZEN" ? 1.5 : 0.8,
  };
}
