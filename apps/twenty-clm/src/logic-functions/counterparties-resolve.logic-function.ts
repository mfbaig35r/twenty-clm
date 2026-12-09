import { defineLogicFunction } from 'twenty-sdk/define';
import { type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { loadCounterpartyRecords } from 'src/consolidation/find-candidates.util';
import { resolveCounterparty } from 'src/consolidation/resolve-counterparty.util';
import {
  badRequest,
  clampLimit,
  type Warning,
} from 'src/portfolio/list-envelope.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { query?: string; limit?: number };

const MAX_LIMIT = 25;

/**
 * POST /s/counterparties/resolve: who a name might refer to among the workspace's Companies and People, with the
 * contracts behind each candidate, what the documents called them, and the records they might be confused with.
 * Reads as the calling member. Never chooses: an ambiguous answer is the answer.
 */
const handler = async (event: RoutePayload) => {
  const input = routeBody<Input>(event);
  const query = (input.query ?? '').trim();
  if (query.length < 2 || query.length > 200)
    return badRequest('query must be 2 to 200 characters', {});
  const limit = clampLimit(input.limit, 10, MAX_LIMIT);

  const ourEntities = (process.env.OUR_ENTITIES ?? '')
    .split('|')
    .map((e) => e.trim())
    .filter(Boolean);
  const result = resolveCounterparty(
    await loadCounterpartyRecords(new CoreApiClient()),
    query,
    limit,
    ourEntities,
  );
  const warnings: Warning[] = [
    {
      code: 'pattern_match',
      message:
        'Candidates come from the record name, its legal-form-stripped key, the names documents used for the party, and the domain; not from meaning',
    },
  ];
  if (result.contractsWithoutCounterparty > 0)
    warnings.push({
      code: 'contracts_without_counterparty',
      message: `${result.contractsWithoutCounterparty} contracts record no counterparty company or contact and cannot be found by this tool; search_contracts by name may still find them`,
    });
  if (result.candidates.some((c) => c.ourEntity))
    warnings.push({
      code: 'our_entity',
      message:
        'A candidate is one of our own entities (OUR_ENTITIES); it is a party to its contracts, not a counterparty',
    });
  if (result.resolution === 'ambiguous')
    warnings.push({
      code: 'ambiguous',
      message:
        'More than one record could be meant, or the one match has a possible duplicate; ask which, or answer per candidate. Do not pick.',
    });
  return { ...result, warnings };
};

export default defineLogicFunction({
  universalIdentifier: '32e3c700-2957-4e91-b53e-1b5dbf3720d0',
  name: 'counterparties-resolve',
  description:
    'Resolve a counterparty name to candidate Companies and People with evidence; never picks',
  timeoutSeconds: 60,
  handler,
  httpRouteTriggerSettings: {
    path: '/counterparties/resolve',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
