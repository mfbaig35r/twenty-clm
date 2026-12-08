import { describe, expect, it } from 'vitest';

import {
  contractState,
  type HealthInputs,
} from 'src/portfolio/contract-health.util';

const base: HealthInputs = {
  status: 'ACTIVE',
  openProposals: 0,
  overdueObligations: 0,
  pendingApprovals: 0,
  latestVersion: { clauseCount: 120, clauseCoverage: 0.995 },
  hasDigest: true,
  hasEndDate: true,
};

describe('contractState', () => {
  it('is ok when nothing needs a person', () => {
    expect(contractState(base)).toEqual({
      lifecycle: 'open',
      phase: 'ACTIVE',
      health: 'ok',
      reasons: [],
    });
  });

  it('closes expired and terminated contracts and keeps renewed ones open', () => {
    expect(contractState({ ...base, status: 'EXPIRED' }).lifecycle).toBe(
      'closed',
    );
    expect(contractState({ ...base, status: 'TERMINATED' }).lifecycle).toBe(
      'closed',
    );
    expect(contractState({ ...base, status: 'RENEWED' }).lifecycle).toBe(
      'open',
    );
  });

  it('blocks on an unindexed latest version and on pending approvals', () => {
    const unindexed = contractState({
      ...base,
      latestVersion: { clauseCount: null, clauseCoverage: null },
    });
    expect(unindexed.health).toBe('blocked');
    expect(unindexed.reasons.map((r) => r.code)).toEqual([
      'latest_version_unindexed',
    ]);
    const pending = contractState({ ...base, pendingApprovals: 2 });
    expect(pending.health).toBe('blocked');
    expect(pending.reasons[0].detail).toBe(
      '2 approval steps awaiting a decision',
    );
  });

  it('asks for attention on proposals, overdue obligations, block segmentation, a missing digest and a missing end date', () => {
    const state = contractState({
      ...base,
      openProposals: 3,
      overdueObligations: 1,
      latestVersion: { clauseCount: 40, clauseCoverage: 0.93 },
      hasDigest: false,
      hasEndDate: false,
    });
    expect(state.health).toBe('attention_required');
    expect(state.reasons.map((r) => r.code)).toEqual([
      'latest_version_block_segmented',
      'open_proposals',
      'overdue_obligations',
      'digest_missing',
      'no_end_date',
    ]);
    expect(state.reasons[0].detail).toContain('93%');
  });

  it('does not ask for an end date on a draft or a closed contract, and does not blame a digest on a document that has none', () => {
    expect(
      contractState({ ...base, status: 'DRAFT', hasEndDate: false }).reasons,
    ).toEqual([]);
    expect(
      contractState({ ...base, status: 'EXPIRED', hasEndDate: false }).reasons,
    ).toEqual([]);
    const none = contractState({
      ...base,
      latestVersion: null,
      hasDigest: false,
    });
    expect(none.reasons.map((r) => r.code)).toEqual(['no_document']);
    expect(none.health).toBe('attention_required');
  });
});
