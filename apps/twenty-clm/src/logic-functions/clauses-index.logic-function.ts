import { defineLogicFunction } from 'twenty-sdk/define';

import { indexVersionClauses } from 'src/clauses/index-version-clauses.service';
import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import { type RunContext } from 'src/types/run-context';
import {
  assertCallerCanUpdateVersionContract,
  authorizationResponse,
} from 'src/utils/assert-caller-can-update.util';
import { errorMessage } from 'src/utils/error-message.util';
import { jsonResponse } from 'src/utils/json-response.util';
import { routeBody } from 'src/utils/route-body.util';

type CreatedEvent = { recordId?: string };
type RouteInput = { documentVersionId?: string; force?: boolean };

/**
 * Structure on ingestion: every stored .docx version is cut into clauses and entities when it is created,
 * and can be re-cut on demand at POST /s/clauses/index (force to rebuild after a segmenter change).
 */
const handler = async (event: unknown, context?: RunContext) => {
  const asEvent = event as CreatedEvent;
  const fromEvent = Boolean(asEvent.recordId);
  const input = fromEvent
    ? { documentVersionId: asEvent.recordId, force: false }
    : routeBody<RouteInput>(event);
  if (!input.documentVersionId)
    return jsonResponse({ error: 'documentVersionId is required' }, 400);
  // On the route, the caller must be allowed to change the version's contract; the event path runs as the app.
  if (!fromEvent) {
    try {
      await assertCallerCanUpdateVersionContract(
        event as { userWorkspaceId?: string | null },
        input.documentVersionId,
        context,
      );
    } catch (error) {
      const response = authorizationResponse(error);
      if (response) return response;
      throw error;
    }
  }
  try {
    // On creation a migrated file gets its clauses only; the migration's own read runs the model steps.
    return await indexVersionClauses(
      input.documentVersionId,
      input.force === true,
      undefined,
      undefined,
      fromEvent ? 'unless-migrated' : true,
    );
  } catch (error) {
    if (errorMessage(error) === 'Document version not found')
      return jsonResponse({ error: 'Document version not found' }, 404);
    throw error;
  }
};

export default defineLogicFunction({
  universalIdentifier: 'b9e9573e-a754-4e66-97b5-fb12f58e4e02',
  name: 'clauses-index',
  description: 'Cut a document version into clauses and the facts they state',
  timeoutSeconds: 300,
  retryLimit: 1,
  handler,
  eventTriggerSettings: {
    on: 'recordEvent',
    objectUniversalIdentifier: CLM_OBJECT.documentVersion,
    action: 'created',
  },
  httpRouteTriggerSettings: {
    path: '/clauses/index',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
