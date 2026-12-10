import { describe, expect, it } from 'vitest';

import {
  asCaller,
  assertPersonBehindRun,
  CallerForbiddenError,
  classifyGraphqlError,
  RecordNotFoundError,
} from 'src/utils/assert-caller-can-update.util';

describe('classifyGraphqlError', () => {
  it('reads the platform error codes', () => {
    expect(
      classifyGraphqlError({
        errors: [
          {
            message: 'Entity performing the request does not have permission',
            extensions: { code: 'FORBIDDEN', subCode: 'PERMISSION_DENIED' },
          },
        ],
      }),
    ).toBe('forbidden');
    expect(
      classifyGraphqlError({
        errors: [
          {
            message: 'Record not found',
            extensions: { code: 'NOT_FOUND', subCode: 'RECORD_NOT_FOUND' },
          },
        ],
      }),
    ).toBe('not-found');
  });
  it('treats a network failure or a rate limit as neither', () => {
    expect(classifyGraphqlError(new Error('fetch failed'))).toBe('other');
    expect(
      classifyGraphqlError({
        errors: [
          {
            message: 'Rate limit exceeded',
            extensions: { code: 'TOO_MANY_REQUESTS' },
          },
        ],
      }),
    ).toBe('other');
  });
});

describe('assertPersonBehindRun', () => {
  it('accepts a member from the event or the run context, and refuses a bare API key unless the workspace opts in', () => {
    expect(() =>
      assertPersonBehindRun({ userWorkspaceId: 'u1' }, 'contract', {}),
    ).not.toThrow();
    expect(() =>
      assertPersonBehindRun({}, 'contract', {}, { workspaceMemberId: 'm1' }),
    ).not.toThrow();
    expect(() => assertPersonBehindRun({}, 'contract', {})).toThrow(
      CallerForbiddenError,
    );
    expect(() =>
      assertPersonBehindRun({}, 'contract', { ROUTES_ACCEPT_API_KEYS: 'true' }),
    ).not.toThrow();
  });
});

describe('asCaller', () => {
  const refusal = {
    errors: [{ message: 'no', extensions: { code: 'FORBIDDEN' } }],
  };
  const missing = {
    errors: [
      { message: 'Record not found', extensions: { code: 'NOT_FOUND' } },
    ],
  };

  it('passes a successful write through and turns the platform refusal into the route errors', async () => {
    await expect(asCaller('contract', async () => 'ok')).resolves.toBe('ok');
    await expect(
      asCaller('obligation', async () => {
        throw refusal;
      }),
    ).rejects.toBeInstanceOf(CallerForbiddenError);
    await expect(
      asCaller('approval', async () => {
        throw missing;
      }),
    ).rejects.toBeInstanceOf(RecordNotFoundError);
  });

  it('rethrows anything that is not an authorization answer, so an outage is never read as a refusal', async () => {
    const outage = new Error('fetch failed');
    await expect(
      asCaller('contract', async () => {
        throw outage;
      }),
    ).rejects.toBe(outage);
  });
});
