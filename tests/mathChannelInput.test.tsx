// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { OscilloscopePanel } from '@/components/OscilloscopePanel';
import { parseMathScale } from '@/services/mathChannels';
import { CaptureStore } from '@/state/captureStore';
import { DEFS } from '@/defs';

beforeEach(() => {
  HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as never;
});
afterEach(cleanup);

const openMath = () => {
  render(<OscilloscopePanel store={new CaptureStore(DEFS)} />);
  fireEvent.click(screen.getByTitle('Host-side math channel'));
};
const pick = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const addButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'add math channel' });

describe('math channel form', () => {
  it('names both inputs, also when input A holds a capital B', () => {
    openMath();
    pick('Operation', 'difference');
    pick('Input A', 'VehicleEngine.BATTERY_VOLTAGE');
    pick('Input B', 'VehicleSpeed.VEHICLE_SPEED');
    fireEvent.click(addButton());
    expect(screen.getByTitle('[math] VehicleEngine.BATTERY_VOLTAGE − VehicleSpeed.VEHICLE_SPEED')).toBeTruthy();
  });

  it('keeps the name of a derivative input that holds a capital B', () => {
    openMath();
    pick('Input A', 'VehicleEngine.BATTERY_VOLTAGE');
    fireEvent.click(addButton());
    expect(screen.getByTitle('[math] d(VehicleEngine.BATTERY_VOLTAGE)/dt')).toBeTruthy();
  });

  it('does not add a channel without a scale', () => {
    openMath();
    pick('Scale', '');
    expect(addButton().disabled).toBe(true);
    pick('Scale', '0,5');
    expect(addButton().disabled).toBe(false);
  });

  it('reads a decimal comma and refuses text', () => {
    expect(['0.5', '0,5', ' -2 ', '', ' ', 'x', '1,2,3'].map(parseMathScale)).toEqual([0.5, 0.5, -2, null, null, null, null]);
  });
});
