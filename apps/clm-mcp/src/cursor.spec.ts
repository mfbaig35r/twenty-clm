import { describe, expect, it } from 'vitest';

import { createCursorCodec } from './cursor.ts';
import { AdapterError } from './errors.ts';

describe('cursor codec', () => {
  const codec = createCursorCodec('secret', 1000, () => 1_000_000);

  it('round-trips an upstream cursor for the same scope', () => {
    const token = codec.encode('eyJ...', 'p:search_clauses:{"query":"x"}');
    expect(codec.decode(token, 'p:search_clauses:{"query":"x"}')).toBe(
      'eyJ...',
    );
  });

  it('refuses a cursor for another query or caller', () => {
    const token = codec.encode('u', 'alice:search_clauses:{}');
    expect(() => codec.decode(token, 'bob:search_clauses:{}')).toThrow(
      AdapterError,
    );
    expect(() => codec.decode(token, 'alice:search_contracts:{}')).toThrowError(
      /different query or caller/,
    );
  });

  it('refuses tampering, malformed input and expiry', () => {
    const token = codec.encode('u', 's');
    const [payload, sig] = token.split('.');
    expect(() => codec.decode(`${payload}x.${sig}`, 's')).toThrowError(
      /not issued/,
    );
    expect(() => codec.decode('nonsense', 's')).toThrowError(/malformed/);
    const late = createCursorCodec('secret', 1000, () => 1_002_000);
    expect(() => late.decode(token, 's')).toThrowError(/expired/);
    const other = createCursorCodec('other-secret', 1000, () => 1_000_000);
    expect(() => other.decode(token, 's')).toThrowError(/not issued/);
  });

  it('describes the failure as invalid input with a next step', () => {
    try {
      codec.decode('a.b', 's');
    } catch (error) {
      const e = error as AdapterError;
      expect(e.code).toBe('invalid_argument');
      expect(e.retryable).toBe(false);
      expect(e.nextStep).toContain('without a cursor');
    }
  });
});
