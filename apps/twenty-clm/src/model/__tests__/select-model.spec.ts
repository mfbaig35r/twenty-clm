import { describe, expect, it } from 'vitest';

import { ModelConfigurationError } from 'src/model/model-configuration-error';
import { selectComplete } from 'src/model/select-model';

describe('selectComplete', () => {
  it('is off by default and for the stub, which has no model', () => {
    expect(selectComplete({})).toBeNull();
    expect(selectComplete({ AI_PROVIDER: 'off' })).toBeNull();
    expect(selectComplete({ AI_PROVIDER: 'stub', AI_API_KEY: 'k' })).toBeNull();
  });

  it('refuses a provider named without a key, loudly, like selectProvider does', () => {
    expect(() => selectComplete({ AI_PROVIDER: 'anthropic' })).toThrow(
      ModelConfigurationError,
    );
    expect(() =>
      selectComplete({ AI_PROVIDER: 'openai', AI_API_KEY: ' ' }),
    ).toThrow(/AI_API_KEY/);
  });

  it('names the provider and the model it chose, with the documented defaults', () => {
    expect(
      selectComplete({ AI_PROVIDER: 'Anthropic', AI_API_KEY: 'k' }),
    ).toMatchObject({ provider: 'anthropic', model: 'claude-sonnet-5' });
    const chosen = selectComplete({
      AI_PROVIDER: 'openai',
      AI_API_KEY: 'k',
      AI_MODEL: 'gpt-5-mini',
    });
    expect(chosen).toMatchObject({ provider: 'openai', model: 'gpt-5-mini' });
    expect(chosen?.lastUsage()).toBeNull();
  });
});
