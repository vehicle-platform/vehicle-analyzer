import { describe, expect, it } from 'vitest';
import { parseVectorAsc } from '@/services/logParser';

const asc = (header: string, ...lines: string[]) => parseVectorAsc(['date Mon Jan 1 00:00:00 2026', header, ...lines].join('\n'));

describe('ASC header line', () => {
  it('reads decimal identifiers and data bytes with base dec', () => {
    const frames = asc(
      'base dec  timestamps absolute',
      '0.010000 1  256             Rx   d 4 0 16 100 255  Length = 244000 BitCount = 125 ID = 256',
      '0.020000 1  66000x          Tx   d 2 7 8'
    );
    expect(frames).toHaveLength(2);
    expect(frames[0]).toMatchObject({ id: 0x100, idHex: '0x100', isExtended: false, dlc: 4, data: [0, 16, 100, 255], timestamp: 0.01 });
    expect(frames[1]).toMatchObject({ id: 66000, isExtended: true, data: [7, 8] });
  });

  it('adds up relative timestamps, including events that are not data frames', () => {
    const frames = asc(
      'base hex  timestamps relative',
      '0.500000 1  100             Rx   d 1 01',
      '0.250000 1  ErrorFrame',
      '0.250000 1  100             Rx   d 1 02',
      '0.125000 1  100             Rx   d 1 03'
    );
    expect(frames.map((f) => f.timestamp)).toEqual([0.5, 1, 1.125]);
  });

  it('keeps hex and absolute times for the default header and without one', () => {
    const line = '1.500000 1  100             Rx   d 2 10 FF';
    for (const text of [`base hex  timestamps absolute\n${line}`, line]) {
      expect(parseVectorAsc(text)[0]).toMatchObject({ id: 0x100, data: [0x10, 0xff], timestamp: 1.5 });
    }
  });
});
