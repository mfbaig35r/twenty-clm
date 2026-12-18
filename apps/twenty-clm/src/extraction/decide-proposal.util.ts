import { CoreApiClient } from 'twenty-client-sdk/core';

import { applyProposal } from 'src/extraction/apply-proposal.util';
import { isProposableField } from 'src/extraction/types';
import { notFoundAs } from 'src/utils/not-found-as.util';
import { asCaller } from 'src/utils/assert-caller-can-update.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { type ActorDescription } from 'src/utils/describe-actor.util';

export type Decision = 'ACCEPT' | 'REJECT';

/** What a decision needs to know about a proposal, read once and shared by the direct route and the preview/commit pair. */
export type ProposalForDecision = {
  id: string;
  name: string | null;
  contractField: string | null;
  proposedValue: string | null;
  currentValue: string | null;
  status: string | null;
  verification: string | null;
  confidence: number | null;
  quote: string | null;
  clausePath: string | null;
  updatedAt: string;
  contractId: string;
  contractName: string | null;
  contractUpdatedAt: string;
  documentVersionId: string | null;
};

export const loadProposalForDecision = async (
  client: CoreApiClient,
  proposalId: string,
): Promise<ProposalForDecision | null> => {
  const { extractionProposal: p } = await client
    .query({
      extractionProposal: {
        __args: { filter: { id: { eq: proposalId } } },
        id: true,
        name: true,
        contractField: true,
        proposedValue: true,
        currentValue: true,
        status: true,
        verification: true,
        confidence: true,
        quote: true,
        updatedAt: true,
        contractId: true,
        documentVersionId: true,
        contract: { name: true, updatedAt: true },
        documentClause: { clausePath: true },
      },
    })
    .catch((error) => notFoundAs(error, { extractionProposal: null }));
  if (!p?.contractId) return null;
  return {
    id: p.id,
    name: p.name ?? null,
    contractField: p.contractField ?? null,
    proposedValue: p.proposedValue ?? null,
    currentValue: p.currentValue ?? null,
    status: p.status ?? null,
    verification: p.verification ?? null,
    confidence: p.confidence ?? null,
    quote: p.quote ?? null,
    clausePath: p.documentClause?.clausePath ?? null,
    updatedAt: String(p.updatedAt ?? ''),
    contractId: p.contractId,
    contractName: p.contract?.name ?? null,
    contractUpdatedAt: String(p.contract?.updatedAt ?? ''),
    documentVersionId: p.documentVersionId ?? null,
  };
};

export type DecisionReceipt = {
  proposalId: string;
  contractId: string;
  field: string | null;
  decision: Decision;
  before: string | null;
  after: string | null;
  applied: Record<string, unknown>;
  event: { id: string; sequence: number; hash: string };
  decidedAt: string;
};

/**
 * The decision itself: accepting writes the contract field through the same path the Review tab uses, both
 * outcomes update the proposal and append an audit event whose id is the receipt. Authorization is the caller's
 * business and happens before this is called.
 */
export const decideProposal = async (
  client: CoreApiClient,
  proposal: ProposalForDecision,
  decision: Decision,
  actor: ActorDescription,
  /** The caller's client for the contract, company and person writes; the proposal and the event stay the app's. */
  writer: CoreApiClient = client,
): Promise<DecisionReceipt | { error: string; status: number }> => {
  let applied: Record<string, unknown> = {};
  if (decision === 'ACCEPT') {
    const field = proposal.contractField ?? '';
    if (!isProposableField(field))
      return { error: `Unknown contract field ${field}`, status: 422 };
    const result = await asCaller('contract', () =>
      applyProposal(
        writer,
        proposal.contractId,
        field,
        proposal.proposedValue ?? '',
        // A person accepting a counterparty the workspace does not have yet means: add it. Names that read as a
        // person or a placeholder are still refused; duplicates surface on the Counterparties page.
        { createCompany: true },
      ),
    );
    if ('error' in result) return result;
    applied = result.applied;
  }
  const now = new Date().toISOString();
  await client.mutation({
    updateExtractionProposal: {
      __args: {
        id: proposal.id,
        data: {
          status: decision === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED',
          decidedAt: now,
        },
      },
      id: true,
    },
  });
  const event = await recordDocumentEvent({
    eventType: 'EXTRACTION_DECIDED',
    name: `${decision === 'ACCEPT' ? 'Accepted' : 'Rejected'} · ${proposal.name ?? 'proposal'}`,
    ...actor,
    contractId: proposal.contractId,
    documentVersionId: proposal.documentVersionId,
    detail: {
      proposalId: proposal.id,
      decision,
      field: proposal.contractField,
      before: proposal.currentValue,
      after:
        decision === 'ACCEPT' ? proposal.proposedValue : proposal.currentValue,
    },
  });
  return {
    proposalId: proposal.id,
    contractId: proposal.contractId,
    field: proposal.contractField,
    decision,
    before: proposal.currentValue,
    after:
      decision === 'ACCEPT' ? proposal.proposedValue : proposal.currentValue,
    applied,
    event,
    decidedAt: now,
  };
};

/** The receipt already written for a proposal, when a commit is replayed after the decision happened. */
export const existingDecisionReceipt = async (
  client: CoreApiClient,
  proposal: ProposalForDecision,
): Promise<DecisionReceipt | null> => {
  const { documentEvents } = await client.query({
    documentEvents: {
      __args: {
        filter: {
          and: [
            { contractId: { eq: proposal.contractId } },
            { eventType: { eq: 'EXTRACTION_DECIDED' } },
          ],
        },
        orderBy: [{ sequence: 'DescNullsLast' }],
        first: 50,
      },
      edges: {
        node: {
          id: true,
          sequence: true,
          hash: true,
          detail: true,
          occurredAt: true,
        },
      },
    },
  });
  for (const { node } of documentEvents?.edges ?? []) {
    let detail: {
      proposalId?: string;
      decision?: Decision;
      before?: string | null;
      after?: string | null;
    } = {};
    try {
      detail = JSON.parse(String(node.detail ?? '{}'));
    } catch {
      continue;
    }
    if (detail.proposalId === proposal.id && detail.decision)
      return {
        proposalId: proposal.id,
        contractId: proposal.contractId,
        field: proposal.contractField,
        decision: detail.decision,
        before: detail.before ?? null,
        after: detail.after ?? null,
        applied: {},
        event: {
          id: node.id,
          sequence: node.sequence ?? 0,
          hash: node.hash ?? '',
        },
        decidedAt: String(node.occurredAt ?? ''),
      };
  }
  return null;
};
