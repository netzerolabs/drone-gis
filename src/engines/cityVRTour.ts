// A synthetic cinematic animation in abstract viewer units, not a real route.
export const CITY_VR_CYCLE = 90;
export function tourPose(t: number) {
  const a = (t % CITY_VR_CYCLE) / CITY_VR_CYCLE * Math.PI * 2;
  return {
    x: -2 + 14 * Math.cos(a), z: 3 + 9 * Math.sin(a),
    y: 4.9 + .65 * Math.sin(2 * a),
    yaw: Math.atan2(-14 * Math.sin(a), 9 * Math.cos(a)),
  };
}
