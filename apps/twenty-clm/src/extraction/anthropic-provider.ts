import {
  EXTRACTABLE_FIELDS,
  type ExtractionProvider,
  type Proposal,
  isExtractableField,
} from 'src/extraction/types';

export const EXTRACTION_SYSTEM = `You read commercial contracts for a legal team. Return ONLY a JSON array. Each item: {"field": one of ${EXTRACTABLE_FIELDS.join(', ')}, "value": string, "confidence": number 0-1, "quote": the exact passage you read it from}.
Dates as YYYY-MM-DD. value as "<ISO currency> <amount>" e.g. "GBP 125000". autoRenew as "true" or "false". noticePeriodDays as a number of days. Omit a field you cannot support with a quote. Never invent.`;

/** Pulls the first JSON array out of a model reply and keeps only well-formed proposals for known fields. */
export const parseProposals = (reply: string): Proposal[] => {
  const start = reply.indexOf('[');
  const end = reply.lastIndexOf(']');
  if (start < 0 || end <= start) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(reply.slice(start, end + 1));
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.flatMap((item) => {
    const p = item as Partial<Record<keyof Proposal, unknown>>;
    if (
      typeof p.field !== 'string' ||
      !isExtractableField(p.field) ||
      typeof p.value !== 'string' ||
      typeof p.quote !== 'string' ||
      p.quote.trim() === ''
    )
      return [];
    const confidence =
      typeof p.confidence === 'number'
        ? Math.min(1, Math.max(0, p.confidence))
        : 0.5;
    return [
      {
        field: p.field,
        value: p.value.trim(),
        confidence,
        quote: p.quote.trim(),
      },
    ];
  });
};

/** Anthropic Messages API. Model pinned by variable and recorded on every proposal; the text is sent, nothing else. */
export const anthropicProvider = (
  apiKey: string,
  model: string,
): ExtractionProvider => ({
  name: 'anthropic',
  model,
  extract: async (text) => {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model,
        max_tokens: 2000,
        system: EXTRACTION_SYSTEM,
        messages: [{ role: 'user', content: text.slice(0, 60_000) }],
      }),
    });
    if (!response.ok)
      throw new Error(
        `Anthropic API ${response.status}: ${(await response.text()).slice(0, 200)}`,
      );
    const body = (await response.json()) as {
      content?: { type: string; text?: string }[];
    };
    const reply = (body.content ?? [])
      .filter((c) => c.type === 'text')
      .map((c) => c.text ?? '')
      .join('\n');
    return parseProposals(reply);
  },
});
