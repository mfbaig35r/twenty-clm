import { describe, expect, it } from 'vitest';

import { CallerForbiddenError, assertPersonBehindRun } from 'src/utils/assert-caller-can-update.util';

describe('assertPersonBehindRun', () => {
  it('lets a signed-in member through whatever the policy says', () => {
    expect(() => assertPersonBehindRun({ userWorkspaceId: 'uw-1' }, 'contract', {})).not.toThrow();
    expect(() => assertPersonBehindRun({ userWorkspaceId: 'uw-1' }, 'contract', { ROUTES_ACCEPT_API_KEYS: 'false' })).not.toThrow();
  });

  it('refuses a run with nobody behind it unless the workspace accepts API keys on routes', () => {
    expect(() => assertPersonBehindRun({ userWorkspaceId: null }, 'contract', {})).toThrow(CallerForbiddenError);
    expect(() => assertPersonBehindRun({}, 'template', { ROUTES_ACCEPT_API_KEYS: 'no' })).toThrow(/API keys are not accepted/);
    expect(() => assertPersonBehindRun({ userWorkspaceId: null }, 'contract', { ROUTES_ACCEPT_API_KEYS: ' TRUE ' })).not.toThrow();
  });
});
