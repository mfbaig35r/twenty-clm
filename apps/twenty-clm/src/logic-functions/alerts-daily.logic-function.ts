import { defineLogicFunction } from 'twenty-sdk/define';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { alertDescription } from 'src/utils/alert-description.util';
import { computeContractDeadlines } from 'src/utils/compute-contract-deadlines.util';
import { daysUntil } from 'src/utils/days-until.util';
import {
  assertCallerIsWorkspaceAdmin,
  authorizationResponse,
} from 'src/utils/assert-caller-can-update.util';
import { type RunContext } from 'src/types/run-context';
import { Response } from 'twenty-sdk/logic-function';

const WATCHED_STATUSES = ['SIGNED', 'ACTIVE', 'EXPIRING', 'RENEWED'] as const;
const PAGE = 100;

type SweepSummary = {
  today: string;
  leadDays: number;
  scanned: number;
  obligationsCreated: number;
  contractsMarkedExpiring: number;
};

/**
 * Daily sweep (also callable on demand at POST /s/alerts/run).
 * For every live contract whose notice deadline or expiry falls within the lead window, make sure an
 * Obligation exists for that exact date (idempotent on contract + kind + due date) and mark the contract
 * Expiring. Missed runs catch up because the test is "within the window", not "exactly today".
 */
const handler = async (
  event?: unknown,
  context?: RunContext,
): Promise<SweepSummary | Response> => {
  // Scheduled runs have no request; an HTTP call does, and then only an administrator may start the sweep by hand.
  if (
    (event as { requestContext?: unknown } | undefined)?.requestContext !==
    undefined
  ) {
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
  }
  const today = new Date().toISOString().slice(0, 10);
  const leadDays = Math.max(1, Number(process.env.ALERT_LEAD_DAYS ?? 90) || 90);
  // Query by end date only loosely: the notice deadline sits before the end date by an arbitrary notice period,
  // so the window test happens in code. Contracts that ended more than 30 days ago are left alone.
  const notLongExpired = new Date(
    Date.parse(`${today}T00:00:00Z`) - 30 * 86_400_000,
  )
    .toISOString()
    .slice(0, 10);
  const client = new CoreApiClient({ runAs: 'application' });
  const summary: SweepSummary = {
    today,
    leadDays,
    scanned: 0,
    obligationsCreated: 0,
    contractsMarkedExpiring: 0,
  };

  let after: string | undefined;
  for (;;) {
    const page = await client.query({
      contracts: {
        __args: {
          filter: {
            status: { in: [...WATCHED_STATUSES] },
            endDate: { gte: notLongExpired },
          },
          first: PAGE,
          ...(after ? { after } : {}),
        },
        edges: {
          node: {
            id: true,
            name: true,
            status: true,
            endDate: true,
            noticePeriodDays: true,
            autoRenew: true,
            ownerId: true,
          },
        },
        pageInfo: { hasNextPage: true, endCursor: true },
      },
    });
    const edges = page.contracts?.edges ?? [];

    for (const { node: contract } of edges) {
      summary.scanned += 1;
      let inWindow = false;

      for (const deadline of computeContractDeadlines({
        endDate: contract.endDate ?? null,
        noticePeriodDays: contract.noticePeriodDays ?? null,
        autoRenew: contract.autoRenew === true,
      })) {
        const days = daysUntil(today, deadline.dueDate);
        if (days > leadDays) continue;
        inWindow = true;

        const existing = await client.query({
          obligations: {
            // A proposed obligation (read from the document, not yet accepted) does not stand in for the sweep's own deadline.
            __args: {
              filter: {
                contractId: { eq: contract.id },
                kind: { eq: deadline.kind },
                dueDate: { eq: deadline.dueDate },
                proposed: { eq: false },
              },
              first: 1,
            },
            edges: { node: { id: true } },
          },
        });
        if ((existing.obligations?.edges ?? []).length > 0) continue;

        await client.mutation({
          createObligation: {
            __args: {
              data: {
                name:
                  deadline.kind === 'RENEWAL_NOTICE'
                    ? `Notice deadline · ${contract.name}`
                    : `Expiry · ${contract.name}`,
                kind: deadline.kind,
                status: days < 0 ? 'OVERDUE' : 'OPEN',
                dueDate: deadline.dueDate,
                recurrence: 'NONE',
                source: 'SWEEP',
                description: alertDescription(
                  contract.name ?? 'contract',
                  deadline,
                  days,
                ),
                contractId: contract.id,
                ...(contract.ownerId ? { ownerId: contract.ownerId } : {}),
              },
            },
            id: true,
          },
        });
        summary.obligationsCreated += 1;
      }

      if (
        inWindow &&
        (contract.status === 'SIGNED' || contract.status === 'ACTIVE')
      ) {
        await client.mutation({
          updateContract: {
            __args: { id: contract.id, data: { status: 'EXPIRING' } },
            id: true,
          },
        });
        summary.contractsMarkedExpiring += 1;
      }
    }

    if (
      !page.contracts?.pageInfo?.hasNextPage ||
      !page.contracts.pageInfo.endCursor
    )
      break;
    after = page.contracts.pageInfo.endCursor;
  }

  return summary;
};

export default defineLogicFunction({
  universalIdentifier: '799cdb91-7ff7-4f35-85d7-0fb3c18a09cd',
  name: 'alerts-daily',
  description:
    'Daily renewal and expiry sweep: creates notice and expiry Obligations inside the lead window and marks contracts Expiring',
  timeoutSeconds: 600,
  retryLimit: 2,
  handler,
  cronTriggerSettings: { pattern: '0 6 * * *', spreadMs: 60 * 60 * 1000 },
  httpRouteTriggerSettings: {
    path: '/alerts/run',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
