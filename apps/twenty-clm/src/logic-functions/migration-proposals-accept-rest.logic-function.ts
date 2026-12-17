import { defineLogicFunction } from 'twenty-sdk/define';
import { type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import {
  decideProposal,
  loadProposalForDecision,
} from 'src/extraction/decide-proposal.util';
import { fieldReviews } from 'src/migration/field-reviews.util';
import { loadRunProposals } from 'src/migration/load-run-proposals.service';
import { runContractIds } from 'src/migration/run-contract-ids.util';
import { type RunContext } from 'src/types/run-context';
import { adminOnly } from 'src/utils/admin-only.util';
import { describeActor } from 'src/utils/describe-actor.util';
import { errorMessage } from 'src/utils/error-message.util';
import { jsonResponse } from 'src/utils/json-response.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { runId?: string; field?: string; limit?: number };

const percent = (n: number | null) =>
  n === null ? 'n/a' : `${Math.round(n * 100)}%`;

/**
 * POST /s/migration/proposals/accept-rest: after a person has checked a field's sample, accepts the rest of that
 * field's proposals in the run: pending, verified in their clause, at least 90% confident (REST_MIN_CONFIDENCE),
 * outside the sample. The sample is measured here, from the proposals' own statuses, not taken from the caller:
 * at least ten (or the whole sample) decided and nine in ten right, or nothing is accepted. Each acceptance is the
 * ordinary decision with its audit event; the run's review log gets one line per call. Up to `limit` (40) per
 * call, so a large run stays inside the app's request budget; call again while `remaining` is above zero.
 * Administrators only.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const refused = await adminOnly(event, context);
  if (refused) return refused;
  const { runId, field, limit = 40 } = routeBody<Input>(event);
  if (!runId || !field)
    return jsonResponse({ error: 'runId and field are required' }, 400);
  const client = new CoreApiClient({ runAs: 'application' });
  const review = fieldReviews(
    runId,
    await loadRunProposals(client, await runContractIds(client, runId)),
  ).find((r) => r.field === field);
  if (!review)
    return jsonResponse(
      { error: `No proposals for ${field} in this run` },
      404,
    );
  if (!review.audit.allowsRest)
    return jsonResponse(
      {
        error:
          'Check the sample first: at least ten (or all of it) decided, and nine in ten right',
        audit: review.audit,
      },
      409,
    );

  const actor = await describeActor(event, context);
  const batch = review.restIds.slice(0, Math.min(Math.max(1, limit), 40));
  let accepted = 0;
  const failed: string[] = [];
  for (const id of batch) {
    try {
      const proposal = await loadProposalForDecision(client, id);
      if (!proposal || proposal.status !== 'PROPOSED') continue;
      const result = await decideProposal(client, proposal, 'ACCEPT', actor);
      if ('error' in result)
        failed.push(`${proposal.contractName ?? id}: ${result.error}`);
      else accepted += 1;
    } catch (error) {
      failed.push(`${id}: ${errorMessage(error).slice(0, 120)}`);
    }
  }

  const { migrationRun } = await client.query({
    migrationRun: {
      __args: { filter: { id: { eq: runId } } },
      reviewLog: true,
    },
  });
  const line = `${new Date().toISOString().slice(0, 10)} · ${field}: sample of ${review.audit.size}, ${review.audit.accepted} of ${review.audit.decided} checked were right (${percent(review.audit.accuracy)}); ${accepted} more accepted after it${failed.length ? `, ${failed.length} failed` : ''}, by ${actor.actor}`;
  await client.mutation({
    updateMigrationRun: {
      __args: {
        id: runId,
        data: {
          reviewLog: [migrationRun?.reviewLog, line].filter(Boolean).join('\n'),
        },
      },
      id: true,
    },
  });
  return {
    field,
    audit: review.audit,
    accepted,
    failed,
    remaining: Math.max(0, review.restIds.length - batch.length),
  };
};

export default defineLogicFunction({
  universalIdentifier: 'a2064241-716f-4670-a7d2-4aee725052cb',
  name: 'migration-proposals-accept-rest',
  description:
    "Accept the rest of a field's verified, confident proposals in a migration run once its sample has been checked; administrators only",
  timeoutSeconds: 300,
  handler,
  httpRouteTriggerSettings: {
    path: '/migration/proposals/accept-rest',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
