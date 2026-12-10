import { describe, expect, it } from 'vitest';

import { anthropicComplete } from 'src/model/anthropic-complete';

const fake = (reply: string) => {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = (async (
    url: string | URL | Request,
    init?: RequestInit,
  ) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(
      JSON.stringify({
        content: [
          { type: 'thinking', thinking: 'hmm' },
          { type: 'text', text: reply },
        ],
        usage: { input_tokens: 210, output_tokens: 42 },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }) as typeof fetch;
  return { calls, fetchImpl };
};

describe('anthropicComplete', () => {
  it('speaks the Messages API with the key header and the system prompt apart from the user turn', async () => {
    const { calls, fetchImpl } = fake('[{"id":"a"}]');
    const out = await anthropicComplete(
      'sk-ant',
      'claude-sonnet-5',
      fetchImpl,
    )('sys', 'user');
    expect(out).toBe('[{"id":"a"}]');
    expect(calls[0].url).toBe('https://api.anthropic.com/v1/messages');
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers['x-api-key']).toBe('sk-ant');
    expect(headers['anthropic-version']).toBe('2023-06-01');
    const body = JSON.parse(String(calls[0].init.body));
    expect(body.model).toBe('claude-sonnet-5');
    expect(body.system).toBe('sys');
    expect(body.messages).toEqual([{ role: 'user', content: 'user' }]);
    expect(body.max_tokens).toBeGreaterThan(0);
  });

  it('keeps only the text blocks of the reply and reports the tokens counted', async () => {
    const { fetchImpl } = fake('reply');
    const seen: unknown[] = [];
    const out = await anthropicComplete('k', 'm', fetchImpl, (u) =>
      seen.push(u),
    )('s', 'u');
    expect(out).toBe('reply');
    expect(seen).toEqual([{ inputTokens: 210, outputTokens: 42 }]);
  });

  it('surfaces API errors with the status and the start of the body', async () => {
    const fetchImpl = (async () =>
      new Response('{"error":"overloaded"}', { status: 529 })) as typeof fetch;
    await expect(
      anthropicComplete('k', 'm', fetchImpl)('s', 'u'),
    ).rejects.toThrow('Anthropic API 529: {"error":"overloaded"}');
  });

  it('gives up on a slow model at its own limit and says so', async () => {
    const slow = ((_url: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(init.signal?.reason ?? new Error('aborted')),
        );
      })) as typeof fetch;
    await expect(
      anthropicComplete(
        'sk-ant',
        'claude-sonnet-5',
        slow,
        undefined,
        20,
      )('sys', 'user'),
    ).rejects.toThrow('Model call timed out after 0.02 s');
  });
});
