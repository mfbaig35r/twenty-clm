import { anthropicProvider } from 'src/extraction/anthropic-provider';
import { openaiProvider } from 'src/extraction/openai-provider';
import { stubProvider } from 'src/extraction/stub-provider';
import { type ExtractionProvider } from 'src/extraction/types';

/** The provider the workspace configured, or null when extraction is off. */
export const selectProvider = (
  env: Record<string, string | undefined> = process.env,
): ExtractionProvider | null => {
  const choice = (env.AI_PROVIDER ?? 'off').trim().toLowerCase();
  if (choice === 'stub') return stubProvider;
  if (choice === 'anthropic') {
    const key = env.AI_API_KEY?.trim();
    if (!key)
      throw new Error(
        'AI_PROVIDER is anthropic but AI_API_KEY is not set. Set it under Settings > Apps > Twenty CLM > Variables.',
      );
    return anthropicProvider(key, env.AI_MODEL?.trim() || 'claude-sonnet-5');
  }
  if (choice === 'openai') {
    const key = env.AI_API_KEY?.trim();
    if (!key)
      throw new Error(
        'AI_PROVIDER is openai but AI_API_KEY is not set. Set it under Settings > Apps > Twenty CLM > Variables.',
      );
    return openaiProvider(
      env.AI_BASE_URL?.trim() || 'https://api.openai.com/v1',
      key,
      env.AI_MODEL?.trim() || 'gpt-4.1-mini',
    );
  }
  return null;
};
