import { describe, expect, it } from 'vitest';

import { selectProvider } from 'src/extraction/select-provider';
import { ModelConfigurationError } from 'src/model/model-configuration-error';

describe('selectProvider', () => {
  it('is off by default, stub on request, and refuses anthropic without a key', () => {
    expect(selectProvider({})).toBeNull();
    expect(selectProvider({ AI_PROVIDER: 'stub' })?.name).toBe('stub');
    expect(() => selectProvider({ AI_PROVIDER: 'anthropic' })).toThrow(
      ModelConfigurationError,
    );
    expect(() => selectProvider({ AI_PROVIDER: 'openai' })).toThrow(
      /AI_API_KEY/,
    );
    expect(
      selectProvider({
        AI_PROVIDER: 'anthropic',
        AI_API_KEY: 'k',
        AI_MODEL: 'm',
      }),
    ).toMatchObject({ name: 'anthropic', model: 'm' });
  });
});
