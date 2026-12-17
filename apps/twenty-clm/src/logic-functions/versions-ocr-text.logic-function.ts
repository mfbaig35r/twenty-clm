import { defineLogicFunction } from 'twenty-sdk/define';
import { type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { indexVersionClauses } from 'src/clauses/index-version-clauses.service';
import { type RunContext } from 'src/types/run-context';
import { adminOnly } from 'src/utils/admin-only.util';
import { EXTRACTED_TEXT_LIMIT } from 'src/utils/extract-document-text.util';
import { jsonResponse } from 'src/utils/json-response.util';
import { notFoundAs } from 'src/utils/not-found-as.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { documentVersionId?: string; text?: string; engine?: string };

/**
 * POST /s/versions/ocr-text: the text of a scanned version, read by OCR outside the app (the migration tool runs
 * it). The stored file is not changed: the text becomes the version's extracted text, marked as from OCR, and its
 * clauses and facts are cut from it. Model steps are left to the migration's read, which this puts the file back
 * in the queue for. Administrators only.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const refused = await adminOnly(event, context);
  if (refused) return refused;
  const { documentVersionId, text, engine } = routeBody<Input>(event);
  if (!documentVersionId || typeof text !== 'string' || !text.trim())
    return jsonResponse(
      { error: 'documentVersionId and a non-empty text are required' },
      400,
    );
  const client = new CoreApiClient({ runAs: 'application' });
  const { documentVersion } = await client
    .query({
      documentVersion: {
        __args: { filter: { id: { eq: documentVersionId } } },
        id: true,
      },
    })
    .catch((error) => notFoundAs(error, { documentVersion: null }));
  if (!documentVersion)
    return jsonResponse({ error: 'Document version not found' }, 404);

  await client.mutation({
    updateDocumentVersion: {
      __args: {
        id: documentVersionId,
        data: {
          extractedText: text.slice(0, EXTRACTED_TEXT_LIMIT),
          textFromOcr: true,
        },
      },
      id: true,
    },
  });
  const index = await indexVersionClauses(
    documentVersionId,
    true,
    client,
    undefined,
    false,
    text,
  );
  // The file waits to be read again, now that there is text: clauses are cut, the model steps are not.
  await client.mutation({
    updateMigrationItems: {
      __args: {
        filter: {
          documentVersionId: { eq: documentVersionId },
          readStatus: { eq: 'NEEDS_OCR' },
        },
        data: {
          readStatus: 'PENDING',
          readNote: `Text read by OCR${engine ? ` (${engine})` : ''}: ${index.clauses} clauses; waiting to be read`,
        },
      },
      id: true,
    },
  });
  return {
    documentVersionId,
    clauses: index.clauses,
    entities: index.entities,
    coverage: index.coverage,
  };
};

export default defineLogicFunction({
  universalIdentifier: '91ee48d1-d161-420a-97c1-c6a2d2f74014',
  name: 'versions-ocr-text',
  description:
    "Store a scanned version's OCR text as its extracted text and cut its clauses from it; administrators only",
  timeoutSeconds: 300,
  handler,
  httpRouteTriggerSettings: {
    path: '/versions/ocr-text',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
