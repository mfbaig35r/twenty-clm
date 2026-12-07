import { type Proposal, isExtractableField } from 'src/extraction/types';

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
