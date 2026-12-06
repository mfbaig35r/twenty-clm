import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { counterpartyAutoAcceptable } from 'src/extraction/counterparty-sanity.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { since?: string; dryRun?: boolean };

/**
 * POST /s/proposals/revert-auto: undo auto-accepted counterparty proposals that the sanity guards refuse (a
 * placeholder from a blank form, a natural person written as a Company). Clears the contract's counterparty when
 * it still points at that company, reopens the proposal, lists the Company left without a contract for a person to
 * delete (the app may create companies but not remove them), and records every step. Runs as the app. `since` limits it to decisions after a time; `dryRun` only reports.
 */
const handler = async (event: RoutePayload) => {
  const { since, dryRun = false } = routeBody<Input>(event);
  const client = new CoreApiClient({ runAs: 'application' });
  const { extractionProposals } = await client.query({
    extractionProposals: {
      __args: { filter: { autoAccepted: { eq: true }, contractField: { eq: 'counterpartyName' }, ...(since ? { decidedAt: { gte: since } } : {}) }, first: 500 },
      edges: { node: { id: true, name: true, proposedValue: true, contractId: true, documentVersionId: true, contract: { counterpartyId: true, counterparty: { id: true, name: true } } } },
    },
  });
  const reverted: string[] = [];
  const kept: string[] = [];
  const orphaned = new Set<string>();
  for (const { node: p } of extractionProposals?.edges ?? []) {
    const value = p.proposedValue ?? '';
    const sane = counterpartyAutoAcceptable(value);
    if (sane.ok) { kept.push(value); continue; }
    reverted.push(`${value} (${sane.reason})`);
    if (dryRun || !p.contractId) continue;
    const company = p.contract?.counterparty;
    // The app may create a Company but not remove one: the link is cleared here and the orphaned record is listed for a person to delete.
    if (company && (company.name ?? '').trim().toLowerCase() === value.trim().toLowerCase()) {
      await client.mutation({ updateContract: { __args: { id: p.contractId, data: { counterpartyId: null } }, id: true } });
      orphaned.add(company.name ?? value);
    }
    await client.mutation({ updateExtractionProposal: { __args: { id: p.id, data: { status: 'PROPOSED', decidedAt: null, autoAccepted: false } }, id: true } });
    await recordDocumentEvent({ eventType: 'EXTRACTION_DECIDED', name: `Reverted auto-accept · ${p.name ?? 'counterparty'}`, actor: 'Twenty CLM (auto-accept)', contractId: p.contractId, documentVersionId: p.documentVersionId ?? null, detail: { proposalId: p.id, decision: 'REVERT', field: 'counterpartyName', value, reason: sane.reason } });
  }
  return new Response(JSON.stringify({ dryRun, reverted: reverted.length, kept: kept.length, revertedValues: reverted, orphanedCompanies: [...orphaned] }), { status: 200, headers: { 'content-type': 'application/json' } });
};

export default defineLogicFunction({
  universalIdentifier: 'b1c2d3e4-f5a6-4b7c-9d8e-0f1a2b3c4d5e',
  name: 'proposals-revert-auto',
  description: 'Undo auto-accepted counterparties that fail the sanity guards: placeholders and people written as companies',
  timeoutSeconds: 300,
  handler,
  httpRouteTriggerSettings: { path: '/proposals/revert-auto', httpMethod: 'POST', isAuthRequired: true },
});
