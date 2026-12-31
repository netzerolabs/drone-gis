import { expect, it } from 'vitest';
import { createInitialUrbanTwin } from './urbanDroneTwinEngine';
import { flightPhase, roadPhase } from './missionTime';

const twin = createInitialUrbanTwin();
it('keeps each flight continuous when reversing and repeats after two legs', () => {
  for (const d of twin.drones) {
    const seconds = d.flightDurationMin * 60;
    const arrival = (1 - d.phaseOffset) * seconds;
    expect(flightPhase(d, arrival - 0.01).returning).toBe(false);
    expect(flightPhase(d, arrival + 0.01).returning).toBe(true);
    expect(flightPhase(d, arrival).fraction).toBeCloseTo(1, 4);
    expect(flightPhase(d, 2 * seconds).fraction).toBeCloseTo(d.phaseOffset);
  }
});
it('uses route distance and speed for a full road circuit', () => {
  for (const v of twin.vans) {
    const lap = v.activeDistanceKm / v.speedKmh * 3600;
    expect(roadPhase(v, lap)).toBeCloseTo(v.progressOffset);
  }
});
