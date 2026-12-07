import {
  EXTRACTION_SYSTEM,
  parseProposals,
} from 'src/extraction/anthropic-provider';
import { type ExtractionProvider } from 'src/extraction/types';

export type Complete = (system: string, user: string) => Promise<string>;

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
    onUsage?: (usage: {
      inputTokens: number | null;
      outputTokens: number | null;
    }) => void,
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
    const response = await fetchImpl(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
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

/** Field extraction through an OpenAI-compatible model, same prompt and parser as the Anthropic provider. */
export const openaiProvider = (
  baseUrl: string,
  apiKey: string,
  model: string,
): ExtractionProvider => {
  const complete = openaiComplete(baseUrl, apiKey, model);
  return {
    name: 'openai',
    model,
    extract: async (text) =>
      parseProposals(await complete(EXTRACTION_SYSTEM, text.slice(0, 60_000))),
  };
};
