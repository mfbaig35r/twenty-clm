import { type Complete, type ModelUsage } from 'src/model/complete.type';

/** The app's own limit on one completion; the platform's outbound limit is the backstop, not the rule. */
export const COMPLETION_TIMEOUT_MS = 120_000;

/**
 * Chat Completions against OpenAI or any compatible endpoint. `baseUrl` is the API root, e.g.
 * https://api.openai.com/v1, a proxy, or an Azure OpenAI deployment root such as
 * https://<resource>.openai.azure.com/openai/deployments/<deployment>; Azure is recognised by its host and gets
 * the api-key header and api-version query it expects. The only place the key is used.
 */
export const openaiComplete =
  (
    baseUrl: string,
    apiKey: string,
    model: string,
    fetchImpl: typeof fetch = fetch,
    onUsage?: (usage: ModelUsage) => void,
    timeoutMs = COMPLETION_TIMEOUT_MS,
  ): Complete =>
  async (system, user) => {
    const root = baseUrl.replace(/\/$/, '');
    const azure = /\.openai\.azure\.com$/i.test(new URL(root).hostname);
    const url = azure
      ? `${root}/chat/completions?api-version=2024-10-21`
      : `${root}/chat/completions`;
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      ...(azure
        ? { 'api-key': apiKey }
        : { authorization: `Bearer ${apiKey}` }),
    };
    // No temperature: reasoning models accept only the default, and the prompts ask for JSON either way.
    const body: Record<string, unknown> = {
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    };
    if (!azure) body.model = model; // Azure routes by deployment in the URL
    let response: Response;
    try {
      response = await fetchImpl(url, {
        signal: AbortSignal.timeout(timeoutMs),
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
    } catch (error) {
      const name = (error as { name?: string }).name;
      if (name === 'TimeoutError' || name === 'AbortError')
        throw new Error(`Model call timed out after ${timeoutMs / 1000} s`);
      throw error;
    }
    if (!response.ok)
      throw new Error(
        `OpenAI API ${response.status}: ${(await response.text()).slice(0, 200)}`,
      );
    const json = (await response.json()) as {
      choices?: {
        message?: { content?: string | { type: string; text?: string }[] };
      }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    onUsage?.({
      inputTokens: json.usage?.prompt_tokens ?? null,
      outputTokens: json.usage?.completion_tokens ?? null,
    });
    const content = json.choices?.[0]?.message?.content;
    return typeof content === 'string'
      ? content
      : (content ?? []).map((c) => c.text ?? '').join('\n');
  };
