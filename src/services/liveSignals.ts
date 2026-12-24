import type { CaptureStore } from '../state/captureStore';

/** One decoded signal of a live batch without CAN frames (vehicle-server DecodedSignalDto). */
export interface LiveSignal {
  /** VSS path. */
  name: string;
  value: number;
  unit: string;
  /** Unix seconds. */
  time: number;
  /** Sending device; null when the server names none. */
  device: string | null;
}

/**
 * Samples of one signal can come slightly out of order: the values of a retained state carry
 * the server's clock, the live ones the vehicle's. A series starts over when time runs
 * backwards, so a step back up to this long drops the sample; a longer one is a clock change.
 */
const MAX_REORDER_SEC = 10;

/** Puts a decoded live signal into the history as a scope channel, one group per device. */
export function ingestLiveSignal(store: CaptureStore, s: LiveSignal): void {
  const key = `live:${s.device ?? ''}:${s.name}`;
  const series = store.history.get(key);
  if (series && series.length > 0) {
    const back = series.timeAt(series.length - 1) - s.time;
    if (back > 0 && back <= MAX_REORDER_SEC) return;
  }
  if (!store.recordedMeta.has(key)) {
    store.setRecordedMeta(key, { label: s.name, group: s.device === null ? 'live signals' : `live signals · ${s.device}`, unit: s.unit });
  }
  store.ingestSample(key, s.time, s.value);
}
