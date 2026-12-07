import { defineLogicFunction } from 'twenty-sdk/define';
import { Response } from 'twenty-sdk/logic-function';

import { indexVersionClauses } from 'src/clauses/index-version-clauses.util';
import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import { type RunContext } from 'src/types/run-context';
import {
  assertCallerCanUpdate,
  CallerForbiddenError,
  forbiddenResponse,
} from 'src/utils/assert-caller-can-update.util';
import { routeBody } from 'src/utils/route-body.util';
import { notFoundAs } from 'src/utils/not-found-as.util';

type CreatedEvent = {
  recordId?: string;
  properties?: { after?: { id?: string; contractId?: string } };
};
type RouteInput = { documentVersionId?: string; force?: boolean };
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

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
    return json({ error: 'documentVersionId is required' }, 400);
  if (!fromEvent) {
    const contractId = asEvent.properties?.after?.contractId;
    try {
      if (contractId)
        await assertCallerCanUpdate(
          event as { userWorkspaceId?: string | null },
          'contract',
          contractId,
          context,
        );
      else {
        // Look the contract up for the permission check.
        const { CoreApiClient } = await import('twenty-client-sdk/core');
        const { documentVersion } = await new CoreApiClient({
          runAs: 'application',
        })
          .query({
            documentVersion: {
              __args: { filter: { id: { eq: input.documentVersionId } } },
              contractId: true,
            },
          })
          .catch((error) => notFoundAs(error, { documentVersion: null }));
        if (!documentVersion?.contractId)
          return json({ error: 'Document version not found' }, 404);
        await assertCallerCanUpdate(
          event as { userWorkspaceId?: string | null },
          'contract',
          documentVersion.contractId,
          context,
        );
      }
    } catch (error) {
      if (error instanceof CallerForbiddenError)
        return forbiddenResponse(error);
      throw error;
    }
  }
  try {
    return await indexVersionClauses(
      input.documentVersionId,
      input.force === true,
    );
  } catch (error) {
    if ((error as Error).message === 'Document version not found')
      return json({ error: 'Document version not found' }, 404);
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
