import { describe, expect, it } from 'vitest';

import { base64ToBytes, bytesToBase64 } from './base64';

describe('base64', () => {
  it('round-trips bytes, including a buffer larger than one chunk', () => {
    const bytes = new Uint8Array(100_000).map((_, i) => i % 251);
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
  });

  it('matches the platform encoder on a small input', () => {
    expect(bytesToBase64(new TextEncoder().encode('PK\u0003\u0004'))).toBe(btoa('PK\u0003\u0004'));
  });
});
