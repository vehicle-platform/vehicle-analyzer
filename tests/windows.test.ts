import { describe, it, expect } from 'vitest';
import { DEFS } from '@/defs';
import { evaluateWindow } from '@/services/windows';
import { seriesOf } from '@/state/ring';

const series = (pts: [number, number][]) => seriesOf(pts.map(([time, value]) => ({ time, value })));

/** A constant value every `stepSec` over [from, to]. */
const steady = (from: number, to: number, value: number, stepSec = 0.1): [number, number][] =>
  Array.from({ length: Math.round((to - from) / stepSec) + 1 }, (_, i) => [from + i * stepSec, value]);

describe('D-079 window entry evaluation', () => {
  const w3 = DEFS.windows.find((w) => w.key === 'W3_WARM_IDLE')!;

  it('qualifies warm idle after min_duration of all conditions holding', () => {
    const h = new Map([
      ['DID.COOLANT_TEMP', series(steady(0, 30, 85))],
      ['DID.VEHICLE_SPEED', series(steady(0, 30, 0))],
      ['DID.ENGINE_SPEED', series([...steady(0, 4.9, 900), ...steady(5, 30, 1300)])],
    ]);
    const s = evaluateWindow(DEFS, w3, h, 30);
    expect(s.conditionsHold).toBe(true);
    expect(s.heldForSec).toBeCloseTo(25);
    expect(s.qualified).toBe(true);
    expect(evaluateWindow(DEFS, w3, h, 20).qualified).toBe(false);
  });

  it('does not count a stale input as met, now or in the past', () => {
    const inputs = (rpm: [number, number][]) =>
      new Map([
        ['DID.COOLANT_TEMP', series(steady(0, 40, 85))],
        ['DID.VEHICLE_SPEED', series(steady(0, 40, 0))],
        ['DID.ENGINE_SPEED', series(rpm)],
      ]);
    const rpmOf = (s: ReturnType<typeof evaluateWindow>) => s.conditions.find((c) => c.input.key === 'DID.ENGINE_SPEED')!;

    // The answers to ENGINE_SPEED stopped at 30 s, the other inputs go on.
    const stopped = evaluateWindow(DEFS, w3, inputs(steady(0, 30, 1300)), 40);
    expect(rpmOf(stopped)).toMatchObject({ value: 1300, stale: true, holds: false });
    expect(stopped.conditionsHold).toBe(false);
    expect(stopped.qualified).toBe(false);

    // A 2 s hole ends the run: held since 32 s, not since 0 s.
    const hole = evaluateWindow(DEFS, w3, inputs([...steady(0, 30, 1300), ...steady(32, 40, 1300)]), 40);
    expect(hole.conditionsHold).toBe(true);
    expect(hole.heldForSec).toBeCloseTo(8);

    // Recorded sessions are thinned out: the age is not checked.
    const thin = evaluateWindow(DEFS, w3, inputs(steady(0, 40, 1300, 2)), 40, { checkStale: false });
    expect(rpmOf(thin)).toMatchObject({ stale: false, holds: true });
    expect(thin.heldForSec).toBeCloseTo(40);
  });

  it('falls back to the republished platform signal when no DID answer was seen', () => {
    const h = new Map([['VehicleEngine.COOLANT_TEMP', series([[0, 50]])]]);
    const s = evaluateWindow(DEFS, w3, h, 1);
    expect(s.conditions[0].input.note).toBe('via VehicleEngine.COOLANT_TEMP');
    expect(s.conditions[0].holds).toBe(false);
  });

  it('reports derived inputs as not observable and event-only windows as not evaluated', () => {
    const w4 = DEFS.windows.find((w) => w.key === 'W4_CRUISE')!;
    expect(evaluateWindow(DEFS, w4, new Map(), 0).conditions[0].holds).toBeNull();
    const w2 = DEFS.windows.find((w) => w.key === 'W2_CRANK')!;
    expect(evaluateWindow(DEFS, w2, new Map(), 0).conditionsHold).toBeNull();
  });
});
