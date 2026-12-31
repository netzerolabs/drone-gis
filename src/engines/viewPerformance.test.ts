import {expect,it} from "vitest";
import {approach,angleTarget,renderInterval,cameraCacheValid} from "./viewPerformance";
it("camera is frame-rate-independent",()=>{const a=approach(0,1,6,1);let b=0;for(let i=0;i<60;i++)b=approach(b,1,6,1/60);expect(a).toBeCloseTo(b);expect(a).toBeGreaterThan(.99)});
it("chooses shortest angle",()=>expect(angleTarget(6.2,.1)).toBeGreaterThan(6.2));
it("adapts frame budget",()=>{expect(renderInterval(true,5)).toBeCloseTo(1000/60);expect(renderInterval(true,20)).toBeCloseTo(1000/45);expect(renderInterval(false,5)).toBeCloseTo(1000/30)});
it("reuses translated raster until camera exceeds its margin",()=>{const a={yaw:0,pitch:1,scale:2,cx:100,cy:100};expect(cameraCacheValid(a,{...a,cx:110},20)).toBe(true);expect(cameraCacheValid(a,{...a,cx:130},20)).toBe(false);expect(cameraCacheValid(a,{...a,yaw:.01},20)).toBe(false)});
