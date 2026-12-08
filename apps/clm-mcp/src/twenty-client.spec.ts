import { describe, expect, it, vi } from 'vitest';

import { AdapterError } from './errors.ts';
import { createTwentyClient } from './twenty-client.ts';

const respond = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

const client = (fetchImpl: typeof fetch, timeoutMs = 25_000) =>
  createTwentyClient({
    baseUrl: 'http://twenty.test/',
    token: async () => 'tok',
    fetchImpl,
    retryDelayMs: 0,
    timeoutMs,
    principalHash: (t) => `h(${t})`,
  });

describe('twenty client', () => {
  it('posts the body to /s/<path> with the caller token and returns JSON', async () => {
    const fetchImpl = vi.fn(
      async (url: string | URL | Request, init?: RequestInit) => {
        expect(String(url)).toBe('http://twenty.test/s/clauses/find');
        const headers = (init?.headers ?? {}) as Record<string, string>;
        expect(headers.authorization).toBe('Bearer tok');
        expect(JSON.parse(String(init?.body))).toEqual({ query: 'x' });
        return respond(200, { hits: [] });
      },
    );
    const result = await client(fetchImpl as unknown as typeof fetch).call(
      'clauses/find',
      { query: 'x' },
    );
    expect(result).toEqual({ hits: [] });
    expect(await client(fetchImpl as unknown as typeof fetch).principal()).toBe(
      'h(tok)',
    );
  });

  it.each([
    [400, 'invalid_argument', false],
    [401, 'permission_denied', false],
    [403, 'permission_denied', false],
    [404, 'not_found', false],
  ])('maps %i to %s', async (status, code, retryable) => {
    const fetchImpl = vi.fn(async () =>
      respond(status, { error: 'why', details: { x: 1 } }),
    );
    const promise = client(fetchImpl as unknown as typeof fetch).call(
      'contracts/get',
      {},
    );
    await expect(promise).rejects.toMatchObject({ code, retryable });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('retries once on 429 and 5xx, then reports a retryable failure', async () => {
    const fetchImpl = vi.fn(async () => respond(500, { error: 'boom' }));
    await expect(
      client(fetchImpl as unknown as typeof fetch).call('p', {}),
    ).rejects.toMatchObject({
      code: 'upstream_unavailable',
      retryable: true,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const limited = vi.fn(async () => respond(429, {}));
    await expect(
      client(limited as unknown as typeof fetch).call('p', {}),
    ).rejects.toMatchObject({
      code: 'rate_limited',
    });
    expect(limited).toHaveBeenCalledTimes(2);
  });

  it('recovers when the retry succeeds', async () => {
    let n = 0;
    const fetchImpl = vi.fn(async () =>
      n++ === 0 ? respond(503, {}) : respond(200, { ok: true }),
    );
    expect(
      await client(fetchImpl as unknown as typeof fetch).call('p', {}),
    ).toEqual({ ok: true });
  });

  it('turns a timeout into upstream_unavailable', async () => {
    const fetchImpl = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const e = new Error('aborted');
            e.name = 'AbortError';
            reject(e);
          });
        }),
    );
    const promise = client(fetchImpl as unknown as typeof fetch, 5).call(
      'slow',
      {},
    );
    await expect(promise).rejects.toBeInstanceOf(AdapterError);
    await expect(promise).rejects.toMatchObject({
      code: 'upstream_unavailable',
      details: { cause: 'timeout' },
    });
  });

  it('never puts record content into an error', async () => {
    const fetchImpl = vi.fn(async () =>
      respond(403, { error: 'no', record: { text: 'secret clause' } }),
    );
    const error = (await client(fetchImpl as unknown as typeof fetch)
      .call('p', {})
      .catch((e) => e)) as AdapterError;
    expect(JSON.stringify(error.details)).not.toContain('secret clause');
  });
});
