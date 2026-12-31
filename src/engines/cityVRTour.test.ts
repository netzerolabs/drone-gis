import { describe, expect, it } from "vitest";
import { CITY_VR_CYCLE, tourPose } from "./cityVRTour";
describe("VR city sightseeing animation",()=>{
  it("loops without jumping at the seam",()=>{
    const a=tourPose(0),b=tourPose(CITY_VR_CYCLE);
    for(const k of ["x","y","z"] as const) expect(a[k]).toBeCloseTo(b[k]);
  });
  it("moves the visual drone while keeping coordinates within the virtual stage",()=>{
    for(let t=0;t<CITY_VR_CYCLE;t+=.25) {
      const p=tourPose(t);
      expect(Number.isFinite(p.yaw)).toBe(true);
      expect(Math.abs(p.x)).toBeLessThan(17);
      expect(Math.abs(p.z)).toBeLessThan(13);
      expect(p.y).toBeGreaterThan(4);
    }
    expect(tourPose(15)).not.toEqual(tourPose(0));
  });
});
