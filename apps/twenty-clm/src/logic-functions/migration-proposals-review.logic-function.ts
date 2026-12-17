import { defineLogicFunction } from 'twenty-sdk/define';
import { type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { fieldReviews } from 'src/migration/field-reviews.util';
import { loadRunProposals } from 'src/migration/load-run-proposals.service';
import { runContractIds } from 'src/migration/run-contract-ids.util';
import { type RunContext } from 'src/types/run-context';
import { adminOnly } from 'src/utils/admin-only.util';
import { jsonResponse } from 'src/utils/json-response.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { runId?: string };

/**
 * POST /s/migration/proposals/review: a run's extraction proposals by contract field, each with the sample a person
 * checks (the same twenty every time), what that sample says so far, and how many proposals accepting the rest
 * would take. Reads only. Administrators only.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const refused = await adminOnly(event, context);
  if (refused) return refused;
  const { runId } = routeBody<Input>(event);
  if (!runId) return jsonResponse({ error: 'runId is required' }, 400);
  const client = new CoreApiClient({ runAs: 'application' });
  const contracts = await runContractIds(client, runId);
  const reviews = fieldReviews(
    runId,
    await loadRunProposals(client, contracts),
  );
  return {
    contracts: contracts.length,
    fields: reviews.map(({ restIds, ...r }) => ({
      ...r,
      rest: restIds.length,
    })),
  };
};

export default defineLogicFunction({
  universalIdentifier: '2a8250d3-8b33-4d2c-9e3c-5e919a90505f',
  name: 'migration-proposals-review',
  description:
    "A migration run's extraction proposals by field, with a fixed sample to check and what accepting the rest would take; administrators only",
  timeoutSeconds: 120,
  handler,
  httpRouteTriggerSettings: {
    path: '/migration/proposals/review',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
