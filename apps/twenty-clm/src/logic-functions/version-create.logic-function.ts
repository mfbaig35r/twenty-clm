import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';

import { createS3Client } from 'src/s3-client/create-s3-client';
import { readStorageConfig } from 'src/utils/read-storage-config.util';
import { type RunContext } from 'src/types/run-context';
import { describeActor } from 'src/utils/describe-actor.util';
import {
  assertCallerCanUpdate,
  assertCallerIsWorkspaceAdmin,
  CallerForbiddenError,
  forbiddenResponse,
} from 'src/utils/assert-caller-can-update.util';
import { storageKeyBelongsTo } from 'src/utils/build-storage-key.util';
import { routeBody } from 'src/utils/route-body.util';
import { storeDocumentVersion } from 'src/utils/store-document-version.util';

const MEMBER_SOURCES: NonNullable<Input['source']>[] = [
  'INTERNAL',
  'COUNTERPARTY',
];
const MEMBER_SURFACES: NonNullable<Input['authoringSurface']>[] = [
  'UPLOAD',
  'WORD_ADDIN',
];

type Input = {
  contractId?: string;
  storageKey?: string;
  fileName?: string;
  contentType?: string;
  source?: 'INTERNAL' | 'COUNTERPARTY' | 'EXPORTED' | 'SIGNED' | 'UNKNOWN';
  authoringSurface?:
    | 'UPLOAD'
    | 'GENERATED'
    | 'WORD_ADDIN'
    | 'BROWSER_EDITOR'
    | 'SIGNATURE'
    | 'MIGRATION';
  note?: string;
};

/** Turn an object the browser just uploaded into the next Document Version of its contract. */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const input = routeBody<Input>(event);

  if (!input.contractId || !input.storageKey || !input.fileName) {
    return new Response(
      JSON.stringify({
        error: 'contractId, storageKey and fileName are required',
      }),
      { status: 400, headers: { 'content-type': 'application/json' } },
    );
  }
  if (!storageKeyBelongsTo(input.storageKey, 'contracts', input.contractId)) {
    return new Response(
      JSON.stringify({
        error: "storageKey must be one this contract's upload was signed for",
      }),
      { status: 403, headers: { 'content-type': 'application/json' } },
    );
  }
  try {
    await assertCallerCanUpdate(event, 'contract', input.contractId, context);
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    throw error;
  }
  // A member uploads internal or counterparty paper. Marking a version signed, exported or of unknown origin, or
  // presenting it as a migration, a generated draft, an editor save or a signature, is for the app's own routes
  // and for administrators (the migration tool runs with an administrator's key).
  const privileged =
    (input.source !== undefined && !MEMBER_SOURCES.includes(input.source)) ||
    (input.authoringSurface !== undefined &&
      !MEMBER_SURFACES.includes(input.authoringSurface));
  if (privileged) {
    try {
      await assertCallerIsWorkspaceAdmin(
        event as { userWorkspaceId?: string | null; requestContext?: unknown },
        context,
      );
    } catch (error) {
      if (error instanceof CallerForbiddenError)
        return new Response(
          JSON.stringify({
            error:
              'Only an administrator may create a signed, exported, migrated or generated version through this route',
          }),
          { status: 403, headers: { 'content-type': 'application/json' } },
        );
      throw error;
    }
  }

  const config = readStorageConfig();

  return storeDocumentVersion(createS3Client(config, 'internal'), config, {
    ...(await describeActor(event, context)),
    contractId: input.contractId,
    storageKey: input.storageKey,
    fileName: input.fileName,
    contentType: input.contentType ?? 'application/octet-stream',
    source: input.source ?? 'INTERNAL',
    authoringSurface: input.authoringSurface ?? 'UPLOAD',
    note: input.note ?? '',
  });
};

export default defineLogicFunction({
  universalIdentifier: '6778eed9-03ce-4527-8c20-b2d4fc4d1819',
  name: 'version-create',
  description:
    'Hash an uploaded file and record it as the next Document Version of a contract',
  timeoutSeconds: 120,
  handler,
  httpRouteTriggerSettings: {
    path: '/versions/create',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
