import { anthropicComplete } from 'src/model/anthropic-complete';
import { type Complete, type ModelUsage } from 'src/model/complete.type';
import { ModelConfigurationError } from 'src/model/model-configuration-error';
import { openaiComplete } from 'src/model/openai-complete';
import { usageBox } from 'src/model/usage-box.util';

/** A chosen provider: the completion function plus what it is, and the usage of its last call. */
export type ChosenModel = {
  complete: Complete;
  model: string;
  provider: string;
  lastUsage: () => ModelUsage | null;
};

/**
 * The model the workspace turned on, or null when AI_PROVIDER is off or the built-in stub (which has no model).
 * A provider named without AI_API_KEY throws ModelConfigurationError: the same misconfiguration is reported the
 * same way for extraction (selectProvider) and for the clause passes, loudly, rather than one of them going quiet.
 */
export const selectComplete = (
  env: Record<string, string | undefined> = process.env,
): ChosenModel | null => {
  const choice = (env.AI_PROVIDER ?? 'off').trim().toLowerCase();
  if (choice !== 'anthropic' && choice !== 'openai') return null;
  const key = env.AI_API_KEY?.trim();
  if (!key) throw new ModelConfigurationError(choice);
  const usage = usageBox();
  if (choice === 'anthropic') {
    const model = env.AI_MODEL?.trim() || 'claude-sonnet-5';
    return {
      complete: anthropicComplete(key, model, fetch, usage.set),
      model,
      provider: 'anthropic',
      lastUsage: usage.get,
    };
  }
  const model = env.AI_MODEL?.trim() || 'gpt-4.1-mini';
  return {
    complete: openaiComplete(
      env.AI_BASE_URL?.trim() || 'https://api.openai.com/v1',
      key,
      model,
      fetch,
      usage.set,
    ),
    model,
    provider: 'openai',
    lastUsage: usage.get,
  };
};
