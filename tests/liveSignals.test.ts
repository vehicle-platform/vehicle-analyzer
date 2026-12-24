import { describe, expect, it } from 'vitest';
import { ingestLiveSignal, type LiveSignal } from '@/services/liveSignals';
import { parseStreamMessage } from '@/services/streamClient';
import { availableChannels } from '@/state/channels';
import { createStore } from './components/helpers';

const SPEED = 'Vehicle.Speed';
const batch = (payload: Record<string, unknown>) => parseStreamMessage({ type: 'batch', payload: { timestamp_us: 1, ...payload } });
const dto = (over: Record<string, unknown> = {}) => ({ name: SPEED, value: 50, unit: '', timestamp_us: 2_000_000, raw_value: null, is_valid: true, ...over });
const sample = (time: number, over: Partial<LiveSignal> = {}): LiveSignal => ({ name: SPEED, value: time, unit: 'km/h', time, device: 'raspi', ...over });

describe('decoded signals of the live stream (MQTT source)', () => {
  it('reads the signals of a batch without frames', () => {
    const r = batch({ frames: [], signals: [dto()], device_id: 'raspi' });
    expect(r.signals).toEqual([{ name: SPEED, value: 50, unit: '', time: 2, device: 'raspi' }]);
    expect(r.rejected).toBe(0);
    expect(parseStreamMessage({ timestamp_us: 1, signals: [dto()] }).signals[0].device).toBeNull();
  });

  it('leaves out invalid and text values and counts malformed ones', () => {
    const r = batch({ signals: [dto({ is_valid: false }), dto({ value: 'NORMAL' }), dto({ timestamp_us: 'x' }), 5] });
    expect(r.signals).toEqual([]);
    expect(r.rejected).toBe(2);
  });

  it('ignores the signals of a batch that has the frames they come from', () => {
    const r = batch({ frames: [{ id: 0x21, data_hex: '00', channel: 2, timestamp_us: 1 }], signals: [dto()] });
    expect(r.frames).toHaveLength(1);
    expect(r.signals).toEqual([]);
  });

  it('makes one scope channel per device and signal', () => {
    const store = createStore();
    ingestLiveSignal(store, sample(1));
    ingestLiveSignal(store, sample(2, { device: 'bench' }));
    const live = availableChannels(store).filter((c) => c.label === SPEED);
    expect(live.map((c) => [c.group, c.unit])).toEqual([
      ['live signals · raspi', 'km/h'],
      ['live signals · bench', 'km/h'],
    ]);
    expect(store.lastTime).toBe(2);
  });

  it('keeps the series when a sample is late, and starts over after a clock change', () => {
    const store = createStore();
    const times = () => store.history.get(`live:raspi:${SPEED}`)!.toArray().map((p) => p.time);
    for (const t of [100, 101, 100.5, 102]) ingestLiveSignal(store, sample(t));
    expect(times()).toEqual([100, 101, 102]);
    ingestLiveSignal(store, sample(50));
    expect(times()).toEqual([50]);
  });
});
