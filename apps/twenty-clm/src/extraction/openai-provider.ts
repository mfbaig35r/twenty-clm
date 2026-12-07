import { parseProposals } from 'src/extraction/parse-proposals.util';
import { type ExtractionProvider } from 'src/extraction/types';
import { openaiComplete } from 'src/model/openai-complete';
import { EXTRACTION_PROMPT } from 'src/prompts/extraction.prompt';

/** The document's text is capped so one call stays inside the model's context and the function's timeout. */
const MAX_TEXT = 60_000;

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
      parseProposals(
        await complete(EXTRACTION_PROMPT.system, text.slice(0, MAX_TEXT)),
      ),
  };
};
