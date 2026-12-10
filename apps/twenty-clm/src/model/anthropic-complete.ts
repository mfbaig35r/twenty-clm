import { type Complete, type ModelUsage } from 'src/model/complete.type';

/** The app's own limit on one completion; the platform's outbound limit is the backstop, not the rule. */
export const COMPLETION_TIMEOUT_MS = 120_000;

const MAX_TOKENS = 6000;

/**
 * Anthropic Messages API as a plain text-in, text-out function. The only place the key is used. `fetchImpl` is
 * injectable so tests can hand it a fake; `onUsage` receives the token counts the API reported.
 */
export const anthropicComplete =
  (
    apiKey: string,
    model: string,
    fetchImpl: typeof fetch = fetch,
    onUsage?: (usage: ModelUsage) => void,
    timeoutMs = COMPLETION_TIMEOUT_MS,
  ): Complete =>
  async (system, user) => {
    let response: Response;
    try {
      response = await fetchImpl('https://api.anthropic.com/v1/messages', {
        signal: AbortSignal.timeout(timeoutMs),
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model,
          max_tokens: MAX_TOKENS,
          system,
          messages: [{ role: 'user', content: user }],
        }),
      });
    } catch (error) {
      const name = (error as { name?: string }).name;
      if (name === 'TimeoutError' || name === 'AbortError')
        throw new Error(`Model call timed out after ${timeoutMs / 1000} s`);
      throw error;
    }
    if (!response.ok)
      throw new Error(
        `Anthropic API ${response.status}: ${(await response.text()).slice(0, 200)}`,
      );
    const body = (await response.json()) as {
      content?: { type: string; text?: string }[];
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    onUsage?.({
      inputTokens: body.usage?.input_tokens ?? null,
      outputTokens: body.usage?.output_tokens ?? null,
    });
    return (body.content ?? [])
      .filter((c) => c.type === 'text')
      .map((c) => c.text ?? '')
      .join('\n');
  };
