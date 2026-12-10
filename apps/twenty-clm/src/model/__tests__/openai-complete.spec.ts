import { describe, expect, it } from 'vitest';

import { openaiComplete } from 'src/model/openai-complete';

const fake = (reply: string) => {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = (async (
    url: string | URL | Request,
    init?: RequestInit,
  ) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: reply } }],
        usage: { prompt_tokens: 120, completion_tokens: 30 },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }) as typeof fetch;
  return { calls, fetchImpl };
};

describe('openaiComplete', () => {
  it('reports the tokens the endpoint counted', async () => {
    const { fetchImpl } = fake('ok');
    const seen: unknown[] = [];
    await openaiComplete(
      'https://api.openai.com/v1',
      'k',
      'm',
      fetchImpl,
      (u) => seen.push(u),
    )('s', 'u');
    expect(seen).toEqual([{ inputTokens: 120, outputTokens: 30 }]);
  });

  it('speaks Chat Completions to OpenAI with a bearer key and the model in the body', async () => {
    const { calls, fetchImpl } = fake('[{"id":"a"}]');
    const out = await openaiComplete(
      'https://api.openai.com/v1/',
      'sk-test',
      'gpt-4.1-mini',
      fetchImpl,
    )('sys', 'user');
    expect(out).toBe('[{"id":"a"}]');
    expect(calls[0].url).toBe('https://api.openai.com/v1/chat/completions');
    expect(
      (calls[0].init.headers as Record<string, string>).authorization,
    ).toBe('Bearer sk-test');
    const body = JSON.parse(String(calls[0].init.body));
    expect(body.model).toBe('gpt-4.1-mini');
    expect(body.messages).toEqual([
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'user' },
    ]);
  });

  it('recognises an Azure deployment root and uses its header and api-version', async () => {
    const { calls, fetchImpl } = fake('ok');
    await openaiComplete(
      'https://acme.openai.azure.com/openai/deployments/gpt41',
      'az-key',
      'ignored',
      fetchImpl,
    )('s', 'u');
    expect(calls[0].url).toBe(
      'https://acme.openai.azure.com/openai/deployments/gpt41/chat/completions?api-version=2024-10-21',
    );
    expect((calls[0].init.headers as Record<string, string>)['api-key']).toBe(
      'az-key',
    );
    expect(JSON.parse(String(calls[0].init.body)).model).toBeUndefined();
  });

  it('surfaces API errors with the status', async () => {
    const fetchImpl = (async () =>
      new Response('nope', { status: 401 })) as typeof fetch;
    await expect(
      openaiComplete(
        'https://api.openai.com/v1',
        'k',
        'm',
        fetchImpl,
      )('s', 'u'),
    ).rejects.toThrow('OpenAI API 401');
  });

  it('gives up on a slow model at its own limit and says so', async () => {
    const slow = ((_url: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(init.signal?.reason ?? new Error('aborted')),
        );
      })) as typeof fetch;
    await expect(
      openaiComplete(
        'https://api.openai.example/v1',
        'sk',
        'gpt',
        slow,
        undefined,
        20,
      )('sys', 'user'),
    ).rejects.toThrow('Model call timed out after 0.02 s');
  });
});
