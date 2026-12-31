import { expect, it } from "vitest";
import { flightStats } from "./flightStats";
import { createInitialUrbanTwin } from "./urbanDroneTwinEngine";
const drone = createInitialUrbanTwin().drones[0];
const leg = drone.flightDurationMin * 60;
const arrival = leg * (1 - drone.phaseOffset);
it("records one delivery, unloads and swaps batteries at base", () => {
  const start = flightStats(drone, 0, 30),
    arrived = flightStats(drone, arrival + 0.01, 30),
    next = flightStats(drone, arrival + leg + 0.01, 30);
  expect(start.completed).toBe(0);
  expect(start.kg).toBeGreaterThan(0);
  expect(arrived.completed).toBe(1);
  expect(arrived.kg).toBe(0);
  expect(arrived.events[0].delivered).toBe(true);
  expect(next.completed).toBe(1);
  expect(next.battery).toBe(100);
  expect(next.trip).toBe(2);
});
it("rebuilds bounded history and late counts on seek", () => {
  const stats = flightStats(drone, leg * 100, 0);
  expect(stats.events.length).toBe(12);
  expect(stats.completed).toBe(50);
  expect(stats.late).toBe(true);
  expect(flightStats(drone, 0, 30).events.length).toBe(1);
});
