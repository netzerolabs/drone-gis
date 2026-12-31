import type { UrbanDroneMission, UrbanGroundVan } from "./urbanDroneTwinEngine";

// One flight leg per planned duration. Reverse on arrival instead of teleporting.
export function flightPhase(d: UrbanDroneMission, seconds: number) {
  const phase =
    (d.phaseOffset + seconds / Math.max(1, d.flightDurationMin * 60)) % 2;
  return {
    fraction: Math.min(0.999999, 1 - Math.abs(phase - 1)),
    returning: phase >= 1,
  };
}
export function roadPhase(v: UrbanGroundVan, seconds: number) {
  return (
    (v.progressOffset +
      (seconds * v.speedKmh) / (3600 * Math.max(0.01, v.activeDistanceKm))) %
    1
  );
}
