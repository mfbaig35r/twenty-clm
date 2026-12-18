import { describe, expect, it } from 'vitest';

import { routeErrorMessage } from 'src/front-components/utils/route-error-message.util';

const failed = (body: unknown) =>
  Object.assign(
    new Error('Request to /s/extractions/decide failed with status 422'),
    { body },
  );

describe('routeErrorMessage', () => {
  it('shows what the route said', () => {
    expect(
      routeErrorMessage(
        failed({ error: 'No company named "Acme" in the workspace.' }),
      ),
    ).toBe('No company named "Acme" in the workspace.');
    expect(
      routeErrorMessage(failed('{"error":"Proposal already accepted"}')),
    ).toBe('Proposal already accepted');
    expect(
      routeErrorMessage(failed({ messages: ['Data validation error.'] })),
    ).toBe('Data validation error.');
  });

  it('falls back to the error message', () => {
    expect(routeErrorMessage(failed(undefined))).toBe(
      'Request to /s/extractions/decide failed with status 422',
    );
    expect(routeErrorMessage('plain')).toBe('plain');
  });
});
