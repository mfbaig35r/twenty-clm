import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

import { AdapterError } from './errors.ts';

/**
 * Cursors leave the adapter signed and bound to the caller and the query that produced them. A cursor for
 * another query, another principal, or a past expiry is refused as invalid input rather than silently paging
 * a different list. The upstream cursor inside is Twenty's own, or an offset for computed lists.
 */
export type CursorCodec = {
  encode: (upstream: string, scope: string) => string;
  decode: (token: string, scope: string) => string;
};

export const DEFAULT_CURSOR_TTL_MS = 30 * 60 * 1000;

const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64url');
const unb64 = (s: string) => Buffer.from(s, 'base64url').toString('utf8');

export const createCursorCodec = (
  secret: string | Buffer = randomBytes(32),
  ttlMs = DEFAULT_CURSOR_TTL_MS,
  now: () => number = Date.now,
): CursorCodec => {
  const sign = (payload: string) =>
    createHmac('sha256', secret).update(payload).digest('base64url');
  return {
    encode: (upstream, scope) => {
      const payload = b64(
        JSON.stringify({ u: upstream, s: scope, e: now() + ttlMs }),
      );
      return `${payload}.${sign(payload)}`;
    },
    decode: (token, scope) => {
      const [payload, sig] = token.split('.');
      if (!payload || !sig) throw invalid('malformed');
      const expected = sign(payload);
      if (
        sig.length !== expected.length ||
        !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
      )
        throw invalid('not issued by this server');
      let parsed: { u?: string; s?: string; e?: number };
      try {
        parsed = JSON.parse(unb64(payload));
      } catch {
        throw invalid('malformed');
      }
      if (typeof parsed.e !== 'number' || parsed.e < now())
        throw invalid('expired');
      if (parsed.s !== scope) throw invalid('for a different query or caller');
      if (typeof parsed.u !== 'string') throw invalid('malformed');
      return parsed.u;
    },
  };
};

const invalid = (why: string) =>
  new AdapterError(
    'invalid_argument',
    `cursor is ${why}`,
    false,
    'Repeat the original call without a cursor and page from its next_cursor',
    { argument: 'cursor' },
  );
