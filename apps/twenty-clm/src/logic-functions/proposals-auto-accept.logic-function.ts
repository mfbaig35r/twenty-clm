import { defineLogicFunction } from 'twenty-sdk/define';
import { type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { applyProposal } from 'src/extraction/apply-proposal.util';
import { asVerification, sameValue } from 'src/clauses/verify-proposal.util';
import { mayAutoAccept } from 'src/extraction/auto-accept-rule.util';
import { isPlaceholderName } from 'src/extraction/counterparty-sanity.util';
import { isExtractableField } from 'src/extraction/types';
import { autoAcceptFloor } from 'src/utils/auto-accept-floor.util';
import { currentContractValue } from 'src/utils/current-contract-value.util';
import { errorMessage } from 'src/utils/error-message.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import {
  assertCallerIsWorkspaceAdmin,
  authorizationResponse,
} from 'src/utils/assert-caller-can-update.util';
import { type RunContext } from 'src/types/run-context';
import { jsonResponse } from 'src/utils/json-response.util';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { limit?: number; contractId?: string };

/**
 * POST /s/proposals/auto-accept: apply the auto-accept rule to proposals that are already open. Same rule as at
 * creation: setting on, field empty, value verified in the cited clause, confidence at or above the floor. Never
 * overwrites. Each acceptance is recorded in the audit log with the app as actor. Walks the open proposals page by
 * page and considers up to `limit` of them per call (default 500); `remaining` says how many were left for the next call.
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
  const { limit = 500, contractId } = routeBody<Input>(event);
  if (
    (process.env.AUTO_ACCEPT_PROPOSALS ?? 'false').trim().toLowerCase() !==
    'true'
  )
    return jsonResponse(
      {
        error:
          'AUTO_ACCEPT_PROPOSALS is not on. Turn it on under Settings > Apps > Twenty CLM > Setup, Metadata from documents.',
      },
      409,
    );
  const floor = autoAcceptFloor();
  const client = new CoreApiClient({ runAs: 'application' });
  const bound = Math.min(Math.max(1, limit), 5000);
  const edges = await pageAll(async (after) => {
    const { extractionProposals } = await client.query({
      extractionProposals: {
        // Verified proposals, plus type and title proposals (which the rules cannot verify); the rule below decides.
        __args: {
          filter: {
            status: { eq: 'PROPOSED' },
            confidence: { gte: floor },
            or: [
              { verification: { eq: 'VERIFIED' } },
              { contractField: { eq: 'contractType' } },
              { contractField: { eq: 'name' } },
            ],
            ...(contractId ? { contractId: { eq: contractId } } : {}),
          },
          orderBy: [{ createdAt: 'AscNullsLast' }],
          first: PAGE,
          ...(after ? { after } : {}),
        },
        edges: {
          node: {
            id: true,
            name: true,
            contractField: true,
            proposedValue: true,
            confidence: true,
            verification: true,
            contractId: true,
            documentVersionId: true,
            documentClause: { clausePath: true },
            documentVersion: { documentIntent: true },
          },
        },
        pageInfo: PAGE_INFO,
      },
    });
    return extractionProposals;
  });
  const matching = edges.map((e) => e.node);
  const rows = matching.slice(0, bound);
  const remaining = matching.length - rows.length;
  let accepted = 0,
    skippedFilled = 0,
    failed = 0,
    confirmed = 0;
  const applied: string[] = [];
  const failures: string[] = [];
  const skippedUnsafe: string[] = [];
  for (const p of rows) {
    const field = p.contractField ?? '';
    if (!p.contractId || !isExtractableField(field)) continue;
    const { contract } = await client.query({
      contract: {
        __args: { filter: { id: { eq: p.contractId } } },
        id: true,
        name: true,
        contractType: true,
        effectiveDate: true,
        endDate: true,
        noticePeriodDays: true,
        autoRenew: true,
        governingLaw: true,
        value: { amountMicros: true, currencyCode: true },
        counterparty: { name: true },
        counterpartyContact: { name: { firstName: true, lastName: true } },
      },
    });
    if (!contract) continue;
    const current = currentContractValue(contract, field);
    if (sameValue(current, p.proposedValue ?? '')) {
      // The contract already holds this value (a person accepted it, or an earlier run did): close the proposal as confirmed.
      await client.mutation({
        updateExtractionProposal: {
          __args: {
            id: p.id,
            data: {
              status: 'ACCEPTED',
              decidedAt: new Date().toISOString(),
              autoAccepted: true,
            },
          },
          id: true,
        },
      });
      confirmed += 1;
      continue;
    }
    if (
      !mayAutoAccept(
        field,
        current,
        asVerification(p.verification),
        p.confidence ?? 0,
        floor,
        {
          intent: p.documentVersion?.documentIntent ?? null,
          value: p.proposedValue ?? '',
        },
      )
    ) {
      skippedFilled += 1;
      continue;
    }
    if (
      field === 'counterpartyName' &&
      isPlaceholderName(p.proposedValue ?? '')
    ) {
      skippedUnsafe.push(`${p.proposedValue} (placeholder)`);
      continue;
    }
    let result;
    try {
      result = await applyProposal(
        client,
        p.contractId,
        field,
        p.proposedValue ?? '',
        { createCompany: true, strict: true },
      );
    } catch (error) {
      // A permission or coercion error on one proposal must not stop the sweep; the proposal simply stays open.
      failures.push(
        `${contract.name}: ${field}: ${errorMessage(error).slice(0, 120)}`,
      );
      failed += 1;
      continue;
    }
    if ('error' in result) {
      failed += 1;
      failures.push(
        `${contract.name}: ${field}: ${result.error.slice(0, 120)}`,
      );
      continue;
    }
    await client.mutation({
      updateExtractionProposal: {
        __args: {
          id: p.id,
          data: {
            status: 'ACCEPTED',
            decidedAt: new Date().toISOString(),
            autoAccepted: true,
          },
        },
        id: true,
      },
    });
    await recordDocumentEvent({
      eventType: 'EXTRACTION_DECIDED',
      name: `Auto-accepted · ${p.name ?? field}`,
      actor: 'Twenty CLM (auto-accept)',
      contractId: p.contractId,
      documentVersionId: p.documentVersionId ?? null,
      detail: {
        proposalId: p.id,
        decision: 'ACCEPT',
        field,
        before: current,
        after: p.proposedValue,
        autoAccepted: true,
        confidence: p.confidence,
        clausePath: p.documentClause?.clausePath ?? null,
      },
    });
    accepted += 1;
    applied.push(`${contract.name}: ${field} = ${p.proposedValue}`);
  }
  return {
    considered: rows.length,
    remaining,
    accepted,
    confirmed,
    skippedFilled,
    skippedUnsafe: skippedUnsafe.length,
    failed,
    applied: applied.slice(0, 50),
    leftForAPerson: skippedUnsafe.slice(0, 30),
    failures: failures.slice(0, 20),
  };
};

export default defineLogicFunction({
  universalIdentifier: '9917fe0d-b7f2-4b70-bd27-cca624a42c6a',
  name: 'proposals-auto-accept',
  description:
    'Apply the auto-accept rule to open proposals: verified, confident, into empty fields only',
  timeoutSeconds: 300,
  handler,
  httpRouteTriggerSettings: {
    path: '/proposals/auto-accept',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
