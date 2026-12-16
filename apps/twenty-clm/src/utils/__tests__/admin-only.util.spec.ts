import { describe, expect, it } from 'vitest';

import { adminOnly } from 'src/utils/admin-only.util';
import { CallerForbiddenError } from 'src/utils/assert-caller-can-update.util';

const event = {} as never;

describe('adminOnly', () => {
  it('lets an administrator through', async () => {
    expect(await adminOnly(event, undefined, async () => undefined)).toBeNull();
  });

  it('answers anyone else with a 403', async () => {
    const response = await adminOnly(event, undefined, async () => {
      throw new CallerForbiddenError(
        'workspace settings',
        'administrators only',
      );
    });
    expect(response?.status).toBe(403);
  });

  it('rethrows what is not an authorization failure', async () => {
    await expect(
      adminOnly(event, undefined, async () => {
        throw new Error('network down');
      }),
    ).rejects.toThrow('network down');
  });
});
