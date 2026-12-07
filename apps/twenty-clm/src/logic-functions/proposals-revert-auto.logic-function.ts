import { defineLogicFunction } from 'twenty-sdk/define';
import { type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { asVerification } from 'src/clauses/verify-proposal.util';
import { mayAutoAccept } from 'src/extraction/auto-accept-rule.util';
import { isPlaceholderName } from 'src/extraction/counterparty-sanity.util';
import { isExtractableField } from 'src/extraction/types';
import { autoAcceptFloor } from 'src/utils/auto-accept-floor.util';
import { jsonResponse } from 'src/utils/json-response.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';
import {
  assertCallerIsWorkspaceAdmin,
  authorizationResponse,
} from 'src/utils/assert-caller-can-update.util';
import { type RunContext } from 'src/types/run-context';
import { routeBody } from 'src/utils/route-body.util';

type Input = { since?: string; dryRun?: boolean };

/**
 * POST /s/proposals/revert-auto: undo auto-accepted proposals that the current rule refuses: a placeholder counterparty,
 * an end date or value from an amendment, a value under 1,000. (People are placed as the counterparty contact, which is valid.) Clears the contract's counterparty when
 * it still points at that company, reopens the proposal, lists the Company left without a contract for a person to
 * merge or remove on the Counterparties page (nothing is trashed without a person's confirmation), and records
 * every step. Runs as the app. `since` limits it to decisions after a time; `dryRun` only reports.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  // Workspace-wide: administrators only (a role with the Workspace Apps permission).
  try {
    await assertCallerIsWorkspaceAdmin(
      event as { userWorkspaceId?: string | null; requestContext?: unknown },
      context,
    );
  } catch (error) {
    const response = authorizationResponse(error);
    if (response) return response;
    throw error;
  }
  const { since, dryRun = false } = routeBody<Input>(event);
  const floor = autoAcceptFloor();
  const client = new CoreApiClient({ runAs: 'application' });
  const extractionProposals = {
    edges: await pageAll((after) =>
      client
        .query({
          extractionProposals: {
            __args: {
              filter: {
                autoAccepted: { eq: true },
                ...(since ? { decidedAt: { gte: since } } : {}),
              },
              first: PAGE,
              after,
            },
            edges: {
              node: {
                id: true,
                name: true,
                contractField: true,
                proposedValue: true,
                currentValue: true,
                confidence: true,
                verification: true,
                contractId: true,
                documentVersionId: true,
                documentVersion: { documentIntent: true },
                contract: {
                  counterpartyId: true,
                  endDate: true,
                  counterparty: { id: true, name: true },
                  value: { amountMicros: true },
                },
              },
            },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.extractionProposals),
    ),
  };
  const reverted: string[] = [];
  const kept: string[] = [];
  const orphaned = new Set<string>();
  for (const { node: p } of extractionProposals?.edges ?? []) {
    const value = p.proposedValue ?? '';
    const field = p.contractField ?? '';
    if (!isExtractableField(field) || !p.contractId) continue;
    let reason: string | null = null;
    if (field === 'counterpartyName') {
      if (isPlaceholderName(value)) reason = 'placeholder';
    } else if (
      !mayAutoAccept(
        field,
        '',
        asVerification(p.verification),
        p.confidence ?? 0,
        // The same floor the accept used, or the revert disagrees with the accept.
        floor,
        { intent: p.documentVersion?.documentIntent ?? null, value },
      )
    )
      reason = 'rule';
    if (!reason) {
      kept.push(`${field}=${value}`);
      continue;
    }
    reverted.push(`${field}=${value} (${reason})`);
    if (dryRun) continue;
    if (field === 'endDate' || field === 'value') {
      // Put the field back to what it was before the app wrote it (empty in every case the rule covers).
      await client.mutation({
        updateContract: {
          __args: {
            id: p.contractId,
            data:
              field === 'endDate'
                ? { endDate: null }
                : { value: { amountMicros: null, currencyCode: '' } },
          },
          id: true,
        },
      });
      await client.mutation({
        updateExtractionProposal: {
          __args: {
            id: p.id,
            data: { status: 'PROPOSED', decidedAt: null, autoAccepted: false },
          },
          id: true,
        },
      });
      await recordDocumentEvent({
        eventType: 'EXTRACTION_DECIDED',
        name: `Reverted auto-accept · ${p.name ?? field}`,
        actor: 'Twenty CLM (auto-accept)',
        contractId: p.contractId,
        documentVersionId: p.documentVersionId ?? null,
        detail: { proposalId: p.id, decision: 'REVERT', field, value, reason },
      });
      continue;
    }
    const company = p.contract?.counterparty;
    // The link is cleared here; the orphaned Company is listed for a person to merge or remove on the Counterparties page.
    if (
      company &&
      (company.name ?? '').trim().toLowerCase() === value.trim().toLowerCase()
    ) {
      await client.mutation({
        updateContract: {
          __args: { id: p.contractId, data: { counterpartyId: null } },
          id: true,
        },
      });
      orphaned.add(company.name ?? value);
    }
    await client.mutation({
      updateExtractionProposal: {
        __args: {
          id: p.id,
          data: { status: 'PROPOSED', decidedAt: null, autoAccepted: false },
        },
        id: true,
      },
    });
    await recordDocumentEvent({
      eventType: 'EXTRACTION_DECIDED',
      name: `Reverted auto-accept · ${p.name ?? 'counterparty'}`,
      actor: 'Twenty CLM (auto-accept)',
      contractId: p.contractId,
      documentVersionId: p.documentVersionId ?? null,
      detail: {
        proposalId: p.id,
        decision: 'REVERT',
        field: 'counterpartyName',
        value,
        reason,
      },
    });
  }
  return jsonResponse({
    dryRun,
    reverted: reverted.length,
    kept: kept.length,
    revertedValues: reverted,
    orphanedCompanies: [...orphaned],
  });
};

export default defineLogicFunction({
  universalIdentifier: '5457cba1-5557-426b-872c-f5bcc8ce7e74',
  name: 'proposals-revert-auto',
  description:
    'Undo auto-accepted counterparties that fail the sanity guards: placeholders and people written as companies',
  timeoutSeconds: 300,
  handler,
  httpRouteTriggerSettings: {
    path: '/proposals/revert-auto',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
