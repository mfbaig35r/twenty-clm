import { parseProposals } from 'src/extraction/parse-proposals.util';
import { type ExtractionProvider } from 'src/extraction/types';
import { anthropicComplete } from 'src/model/anthropic-complete';
import { EXTRACTION_PROMPT } from 'src/prompts/extraction.prompt';

/** The document's text is capped so one call stays inside the model's context and the function's timeout. */
const MAX_TEXT = 60_000;

/** Field extraction through Anthropic: the shared completion with the extraction prompt and parser. */
export const anthropicProvider = (
  apiKey: string,
  model: string,
): ExtractionProvider => {
  const complete = anthropicComplete(apiKey, model);
  return {
    name: 'anthropic',
    model,
    extract: async (text) =>
      parseProposals(
        await complete(EXTRACTION_PROMPT.system, text.slice(0, MAX_TEXT)),
      ),
  };
};
