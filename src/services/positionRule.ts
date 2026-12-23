/**
 * The position rule (D-076, platform invariant 7): which signal, series or VSS path names are
 * GPS position data. A port of `is_position_key` in vehicle-defs `gen/python/vehicle_defs/position.py`;
 * the tests hold it to `privacy/position_rule.yaml` and `privacy/position_vectors.json` of the
 * pinned defs, so a rule change there fails here instead of being missed.
 */

export const HORIZONTAL_TOKENS: ReadonlySet<string> = new Set(['lat', 'latitude', 'lon', 'lng', 'longitude', 'ecef']);
export const VERTICAL_TOKENS: ReadonlySet<string> = new Set(['alt', 'altitude', 'height', 'hmsl']);
/** A vertical name ending in one of these is relative (`altitude_change`), not a position. */
export const RELATIVE_LAST_TOKENS: ReadonlySet<string> = new Set(['change']);
export const PATH_SEGMENTS: ReadonlySet<string> = new Set(['currentlocation', 'position']);

const tokensOf = (name: string): string[] => name.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
/** Marks camelCase boundaries: `gpsLat` -> `gps_Lat`, `GPSLat` -> `GPS_Lat`. */
const splitCamel = (name: string): string => name.replace(/([a-z0-9])(?=[A-Z])/g, '$1_').replace(/([A-Z])(?=[A-Z][a-z])/g, '$1_');

export function isPositionName(name: string): boolean {
  const plain = tokensOf(name);
  // The unsplit tokens are kept so that `hMSL` still reads as `hmsl`.
  const tokens = [...plain, ...tokensOf(splitCamel(name))];
  if (tokens.some((t) => HORIZONTAL_TOKENS.has(t))) return true;
  if (name.split('.').some((segment) => PATH_SEGMENTS.has(segment.toLowerCase()))) return true;
  const relative = plain.length > 0 && RELATIVE_LAST_TOKENS.has(plain[plain.length - 1]);
  return !relative && tokens.some((t) => VERTICAL_TOKENS.has(t));
}
