import { anthropicProvider } from 'src/extraction/anthropic-provider';
import { openaiProvider } from 'src/extraction/openai-provider';
import { stubProvider } from 'src/extraction/stub-provider';
import { type ExtractionProvider } from 'src/extraction/types';
import { ModelConfigurationError } from 'src/model/model-configuration-error';

/**
 * The provider the workspace configured, or null when extraction is off. A provider named without AI_API_KEY
 * throws ModelConfigurationError, the same way selectComplete does for the clause passes.
 */
export const selectProvider = (
  env: Record<string, string | undefined> = process.env,
): ExtractionProvider | null => {
  const choice = (env.AI_PROVIDER ?? 'off').trim().toLowerCase();
  if (choice === 'stub') return stubProvider;
  if (choice !== 'anthropic' && choice !== 'openai') return null;
  const key = env.AI_API_KEY?.trim();
  if (!key) throw new ModelConfigurationError(choice);
  if (choice === 'anthropic')
    return anthropicProvider(key, env.AI_MODEL?.trim() || 'claude-sonnet-5');
  return openaiProvider(
    env.AI_BASE_URL?.trim() || 'https://api.openai.com/v1',
    key,
    env.AI_MODEL?.trim() || 'gpt-4.1-mini',
  );
};
