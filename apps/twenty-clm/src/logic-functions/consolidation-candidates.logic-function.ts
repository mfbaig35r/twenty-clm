import { defineLogicFunction } from 'twenty-sdk/define';
import { type RoutePayload } from 'twenty-sdk/logic-function';

import { CoreApiClient } from 'twenty-client-sdk/core';

import { findCandidates } from 'src/consolidation/find-candidates.util';
import {
  assertPersonBehindRun,
  CallerForbiddenError,
  forbiddenResponse,
} from 'src/utils/assert-caller-can-update.util';

import { type RunContext } from 'src/types/run-context';

/** Possible duplicate counterparties, with the contracts and document names behind each. Proposes; never merges. Reads as the caller. */
const handler = async (event: RoutePayload, context?: RunContext) => {
  try {
    assertPersonBehindRun(
      event as { userWorkspaceId?: string | null },
      'company',
      process.env,
      context,
    );
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    throw error;
  }
  return findCandidates(new CoreApiClient());
};

export default defineLogicFunction({
  universalIdentifier: 'be09de1c-1484-41a4-bad7-8fbb3e5ea3b4',
  name: 'consolidation-candidates',
  description:
    'Possible duplicate Companies and People among contract counterparties, with the evidence for each; proposes only',
  timeoutSeconds: 120,
  handler,
  httpRouteTriggerSettings: {
    path: '/consolidation/candidates',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
