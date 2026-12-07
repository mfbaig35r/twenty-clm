import { describe, expect, it } from 'vitest';

import { autoAcceptFloor } from 'src/utils/auto-accept-floor.util';

describe('autoAcceptFloor', () => {
  it('reads the setting and falls back to 0.8 when it is missing or not a number', () => {
    expect(autoAcceptFloor({})).toBe(0.8);
    expect(autoAcceptFloor({ AUTO_ACCEPT_MIN_CONFIDENCE: '0.9' })).toBe(0.9);
    expect(autoAcceptFloor({ AUTO_ACCEPT_MIN_CONFIDENCE: 'high' })).toBe(0.8);
  });
});
