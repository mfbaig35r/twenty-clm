import { defineLogicFunction } from 'twenty-sdk/define';
import { type RoutePayload } from 'twenty-sdk/logic-function';

import { findCandidates } from 'src/consolidation/find-candidates.util';
import { assertPersonBehindRun, CallerForbiddenError, forbiddenResponse } from 'src/utils/assert-caller-can-update.util';

/** Possible duplicate counterparties, with the contracts and document names behind each. Proposes; never merges. */
const handler = async (event: RoutePayload) => {
  try {
    assertPersonBehindRun(event as { userWorkspaceId?: string | null }, 'company');
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    throw error;
  }
  return findCandidates();
};

export default defineLogicFunction({
  universalIdentifier: 'a1b2c3d4-0020-4e5f-8a9b-0c1d2e3f4a5b',
  name: 'consolidation-candidates',
  description: 'Possible duplicate Companies and People among contract counterparties, with the evidence for each; proposes only',
  timeoutSeconds: 120,
  handler,
  httpRouteTriggerSettings: { path: '/consolidation/candidates', httpMethod: 'POST', isAuthRequired: true },
});
