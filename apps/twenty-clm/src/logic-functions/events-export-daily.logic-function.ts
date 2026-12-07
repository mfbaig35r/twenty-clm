import { defineLogicFunction } from 'twenty-sdk/define';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { createS3Client } from 'src/s3-client/create-s3-client';
import {
  type ExportedEvent,
  buildEventLogExport,
  signEventLogExport,
} from 'src/utils/build-event-log-export.util';
import { eventLogSigningKey } from 'src/utils/event-log-signing-key.util';
import { readStorageConfig } from 'src/utils/read-storage-config.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import {
  assertCallerIsWorkspaceAdmin,
  authorizationResponse,
} from 'src/utils/assert-caller-can-update.util';
import { type RunContext } from 'src/types/run-context';
import { Response } from 'twenty-sdk/logic-function';

const PAGE = 200;

type Summary = {
  exported: number;
  fromSequence: number;
  toSequence: number;
  key: string | null;
  chainOk: boolean;
  brokenAtSequence: number | null;
};

/**
 * ADM-4. Every day (and on demand at POST /s/events/export) write the events since the last export to the
 * object-locked bucket as a signed JSON file, then record the export as an event of its own so the next run
 * knows where to start. The file carries its own chain check, so a reader needs neither the database nor us.
 */
const handler = async (
  event?: unknown,
  context?: RunContext,
): Promise<Summary | Response> => {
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
  const client = new CoreApiClient({ runAs: 'application' });
  const lastExport = await client.query({
    documentEvents: {
      __args: {
        filter: { eventType: { eq: 'LOG_EXPORTED' } },
        orderBy: [{ sequence: 'DescNullsLast' }],
        first: 1,
      },
      edges: { node: { sequence: true, detail: true } },
    },
  });
  const lastDetail = JSON.parse(
    lastExport.documentEvents?.edges?.[0]?.node?.detail ?? '{}',
  ) as { toSequence?: number; headHash?: string };
  const startAfter = lastDetail.toSequence ?? 0;

  const events: ExportedEvent[] = [];
  let after: string | undefined;
  for (;;) {
    const page = await client.query({
      documentEvents: {
        __args: {
          filter: { sequence: { gt: startAfter } },
          orderBy: [{ sequence: 'AscNullsLast' }],
          first: PAGE,
          ...(after ? { after } : {}),
        },
        edges: {
          node: {
            id: true,
            name: true,
            sequence: true,
            previousHash: true,
            hash: true,
            eventType: true,
            occurredAt: true,
            actor: true,
            contractId: true,
            documentVersionId: true,
            detail: true,
          },
        },
        pageInfo: { hasNextPage: true, endCursor: true },
      },
    });
    for (const { node } of page.documentEvents?.edges ?? []) {
      events.push({
        id: node.id,
        name: node.name ?? '',
        sequence: node.sequence ?? 0,
        previousHash: node.previousHash ?? '',
        hash: node.hash ?? '',
        eventType: node.eventType ?? '',
        occurredAt:
          typeof node.occurredAt === 'string'
            ? node.occurredAt
            : new Date(node.occurredAt as unknown as string).toISOString(),
        actor: node.actor ?? '',
        contractId: node.contractId ?? null,
        documentVersionId: node.documentVersionId ?? null,
        detail: node.detail ?? '{}',
      });
    }
    if (
      !page.documentEvents?.pageInfo?.hasNextPage ||
      !page.documentEvents.pageInfo.endCursor
    )
      break;
    after = page.documentEvents.pageInfo.endCursor;
  }
  // A quiet day has nothing new but the record of the last export itself; leave it for the next real export.
  if (events.every((event) => event.eventType === 'LOG_EXPORTED'))
    return {
      exported: 0,
      fromSequence: startAfter,
      toSequence: startAfter,
      key: null,
      chainOk: true,
      brokenAtSequence: null,
    };

  const exportedAt = new Date().toISOString();
  const file = buildEventLogExport(
    events,
    lastDetail.headHash ?? null,
    exportedAt,
  );
  const body = JSON.stringify(file);
  const signature = signEventLogExport(body, eventLogSigningKey());
  const config = readStorageConfig();
  const key = `event-log/${exportedAt.slice(0, 10)}/${exportedAt.replace(/[:.]/g, '-')}-${file.fromSequence}-${file.toSequence}.json`;
  await createS3Client(config, 'internal').send(
    new PutObjectCommand({
      Bucket: config.bucketSigned,
      Key: key,
      Body: body,
      ContentType: 'application/json',
      Metadata: {
        'x-clm-signature': signature,
        'x-clm-head-hash': file.headHash,
      },
    }),
  );

  await recordDocumentEvent({
    eventType: 'LOG_EXPORTED',
    name: `Log exported · ${file.fromSequence} to ${file.toSequence}`,
    actor: 'application',
    detail: {
      fromSequence: file.fromSequence,
      toSequence: file.toSequence,
      count: file.count,
      headHash: file.headHash,
      key,
      signature,
      chainOk: file.chain.ok,
      brokenAtSequence: file.chain.brokenAtSequence,
    },
  });

  return {
    exported: file.count,
    fromSequence: file.fromSequence,
    toSequence: file.toSequence,
    key,
    chainOk: file.chain.ok,
    brokenAtSequence: file.chain.brokenAtSequence,
  };
};

export default defineLogicFunction({
  universalIdentifier: '5d1f7e64-2b0c-4a7a-9c1e-8f3b6d2a4e91',
  name: 'events-export-daily',
  description:
    'Daily export of the document event log, signed, to the write-once bucket',
  timeoutSeconds: 600,
  retryLimit: 2,
  handler,
  cronTriggerSettings: { pattern: '0 7 * * *', spreadMs: 30 * 60 * 1000 },
  httpRouteTriggerSettings: {
    path: '/events/export',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
