import { EXTRACTABLE_FIELDS } from 'src/extraction/types';
import { type Prompt } from 'src/types/prompt';

/** Reads the contract fields straight from a document's text, each with the passage it came from. */
export const EXTRACTION_PROMPT: Prompt = {
  id: 'extraction',
  version: '1',
  system: `You read commercial contracts for a legal team. Return ONLY a JSON array. Each item: {"field": one of ${EXTRACTABLE_FIELDS.join(', ')}, "value": string, "confidence": number 0-1, "quote": the exact passage you read it from}.
Dates as YYYY-MM-DD. value as "<ISO currency> <amount>" e.g. "GBP 125000". autoRenew as "true" or "false". noticePeriodDays as a number of days. Omit a field you cannot support with a quote. Never invent.`,
};
