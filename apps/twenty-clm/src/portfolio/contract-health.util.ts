/**
 * The three-way state an agent needs instead of one status: whether the record is still in play, where it is,
 * and whether anything needs a person. Derived on the server from counts, never inferred by a model.
 */
export type ContractLifecycle = 'open' | 'closed';
export type ContractHealth = 'ok' | 'attention_required' | 'blocked';

export type HealthReasonCode =
  | 'open_proposals'
  | 'overdue_obligations'
  | 'pending_approvals'
  | 'latest_version_unindexed'
  | 'latest_version_block_segmented'
  | 'digest_missing'
  | 'no_end_date'
  | 'no_document';

export type HealthReason = { code: HealthReasonCode; detail: string };

export type HealthInputs = {
  status: string | null | undefined;
  openProposals: number;
  overdueObligations: number;
  pendingApprovals: number;
  /** Null when the contract has no document version at all. */
  latestVersion: {
    clauseCount: number | null;
    clauseCoverage: number | null;
  } | null;
  hasDigest: boolean;
  hasEndDate: boolean;
};

export type ContractState = {
  lifecycle: ContractLifecycle;
  phase: string;
  health: ContractHealth;
  reasons: HealthReason[];
};

const CLOSED_STATUSES = new Set(['TERMINATED', 'EXPIRED']);
/** Statuses where a missing end date stops renewal planning; drafts and requests have none yet by nature. */
const SCHEDULED_STATUSES = new Set(['SIGNED', 'ACTIVE', 'EXPIRING', 'RENEWED']);
export const BLOCK_SEGMENTATION_FLOOR = 0.98;

const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

export const contractState = (input: HealthInputs): ContractState => {
  const phase = input.status ?? 'UNKNOWN';
  const lifecycle: ContractLifecycle = CLOSED_STATUSES.has(phase)
    ? 'closed'
    : 'open';
  const reasons: HealthReason[] = [];
  let blocked = false;

  if (input.latestVersion === null) {
    reasons.push({
      code: 'no_document',
      detail:
        'No document version is stored; clause-level answers are not possible',
    });
  } else if (!input.latestVersion.clauseCount) {
    blocked = true;
    reasons.push({
      code: 'latest_version_unindexed',
      detail:
        'The latest version has not been cut into clauses yet; clause search does not cover it',
    });
  } else if (
    input.latestVersion.clauseCoverage !== null &&
    input.latestVersion.clauseCoverage < BLOCK_SEGMENTATION_FLOOR
  ) {
    reasons.push({
      code: 'latest_version_block_segmented',
      detail: `Clauses account for ${Math.round(input.latestVersion.clauseCoverage * 100)}% of the text; the document fell back to block segmentation, so clause paths are approximate`,
    });
  }
  if (input.pendingApprovals > 0) {
    blocked = true;
    reasons.push({
      code: 'pending_approvals',
      detail: `${plural(input.pendingApprovals, 'approval step')} awaiting a decision`,
    });
  }
  if (input.openProposals > 0)
    reasons.push({
      code: 'open_proposals',
      detail: `${plural(input.openProposals, 'extraction proposal')} open for review; the contract's fields may lag the document`,
    });
  if (input.overdueObligations > 0)
    reasons.push({
      code: 'overdue_obligations',
      detail: `${plural(input.overdueObligations, 'accepted obligation')} past due`,
    });
  if (
    input.latestVersion &&
    input.latestVersion.clauseCount &&
    !input.hasDigest
  )
    reasons.push({
      code: 'digest_missing',
      detail:
        'The model digest failed or has not run; no summary is available for this contract',
    });
  if (
    lifecycle === 'open' &&
    SCHEDULED_STATUSES.has(phase) &&
    !input.hasEndDate
  )
    reasons.push({
      code: 'no_end_date',
      detail:
        'No end date is recorded, so renewal and expiry deadlines cannot be computed',
    });

  const health: ContractHealth = blocked
    ? 'blocked'
    : reasons.length > 0
      ? 'attention_required'
      : 'ok';
  return { lifecycle, phase, health, reasons };
};
