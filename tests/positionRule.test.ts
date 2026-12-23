import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import ruleYaml from '@defs/privacy/position_rule.yaml?raw';
import vectors from '@defs/privacy/position_vectors.json';
import { isPositionChannel } from '@/services/compare';
import { HORIZONTAL_TOKENS, PATH_SEGMENTS, RELATIVE_LAST_TOKENS, VERTICAL_TOKENS } from '@/services/positionRule';

describe('position rule (vehicle-defs privacy/)', () => {
  it.each(vectors.is_position_key.map((v) => [v.name, v.expected] as const))('%j -> %s', (name, expected) => {
    expect(isPositionChannel(name)).toBe(expected);
  });

  it('uses exactly the token lists of the pinned defs', () => {
    expect(parse(ruleYaml)).toEqual({
      horizontal_tokens: [...HORIZONTAL_TOKENS],
      vertical_tokens: [...VERTICAL_TOKENS],
      relative_last_tokens: [...RELATIVE_LAST_TOKENS],
      path_segments: [...PATH_SEGMENTS],
    });
  });
});
