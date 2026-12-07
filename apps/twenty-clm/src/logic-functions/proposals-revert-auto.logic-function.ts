import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { mayAutoAccept } from 'src/extraction/auto-accept-rule.util';
import { isPlaceholderName } from 'src/extraction/counterparty-sanity.util';
import { isExtractableField } from 'src/extraction/types';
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
 * delete (the app may create companies but not remove them), and records every step. Runs as the app. `since` limits it to decisions after a time; `dryRun` only reports.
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
        (p.verification ?? 'NOT_CHECKED') as
          'VERIFIED' | 'UNVERIFIED' | 'NOT_CHECKED',
        p.confidence ?? 0,
        0.8,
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
    // The app may create a Company but not remove one: the link is cleared here and the orphaned record is listed for a person to delete.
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
  return new Response(
    JSON.stringify({
      dryRun,
      reverted: reverted.length,
      kept: kept.length,
      revertedValues: reverted,
      orphanedCompanies: [...orphaned],
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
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
