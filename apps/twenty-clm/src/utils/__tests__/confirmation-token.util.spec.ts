import { describe, expect, it } from 'vitest';

import {
  principalOf,
  signConfirmation,
  verifyConfirmation,
  type ConfirmationClaims,
} from 'src/utils/confirmation-token.util';

const env = { EVENT_LOG_SIGNING_SECRET: 'test-secret' };
const claims: ConfirmationClaims = {
  kind: 'proposal-decision',
  proposalId: 'p1',
  decision: 'ACCEPT',
  principal: 'member-1',
  proposalUpdatedAt: '2026-12-09T00:00:00.000Z',
  contractUpdatedAt: '2026-12-09T00:00:00.000Z',
};

describe('confirmation token', () => {
  it('round-trips the claims and reports the expiry', async () => {
    const token = await signConfirmation(claims, env);
    const result = await verifyConfirmation(token, env);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.claims).toEqual(claims);
      expect(Date.parse(result.expiresAt)).toBeGreaterThan(Date.now());
    }
  });

  it('refuses another secret, a tampered token and an expired one', async () => {
    const token = await signConfirmation(claims, env);
    expect(
      await verifyConfirmation(token, { EVENT_LOG_SIGNING_SECRET: 'other' }),
    ).toEqual({ ok: false, why: 'invalid' });
    expect(await verifyConfirmation(`${token}x`, env)).toEqual({
      ok: false,
      why: 'invalid',
    });
    const expired = await signConfirmation(claims, env, -5);
    expect(await verifyConfirmation(expired, env)).toEqual({
      ok: false,
      why: 'expired',
    });
  });

  it('binds to the member behind the run, the user, or an API key', () => {
    expect(principalOf({}, { workspaceMemberId: 'm' })).toBe('m');
    expect(principalOf({ userWorkspaceId: 'u' }, null)).toBe('u');
    expect(principalOf({}, null)).toBe('api-key');
  });
});
