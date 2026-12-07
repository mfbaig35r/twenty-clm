import { describe, expect, it } from 'vitest';

import { resolveContractApprovalStatus } from 'src/utils/resolve-contract-approval-status.util';

describe('resolveContractApprovalStatus', () => {
  it('a rejection with nothing after it means back to negotiation', () => {
    expect(resolveContractApprovalStatus(['APPROVED', 'REJECTED'])).toBe(
      'IN_NEGOTIATION',
    );
  });
  it('steps opened after a rejection start a new round', () => {
    expect(
      resolveContractApprovalStatus(['APPROVED', 'REJECTED', 'PENDING']),
    ).toBe('PENDING_APPROVAL');
    expect(
      resolveContractApprovalStatus([
        'APPROVED',
        'REJECTED',
        'APPROVED',
        'APPROVED',
      ]),
    ).toBe('APPROVED');
  });
  it('all approved in the only round', () =>
    expect(resolveContractApprovalStatus(['APPROVED', 'APPROVED'])).toBe(
      'APPROVED',
    ));
  it('anything pending stays pending', () =>
    expect(resolveContractApprovalStatus(['APPROVED', 'PENDING'])).toBe(
      'PENDING_APPROVAL',
    ));
  it('no steps is pending', () =>
    expect(resolveContractApprovalStatus([])).toBe('PENDING_APPROVAL'));
});
