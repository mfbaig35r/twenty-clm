import { CoreApiClient } from 'twenty-client-sdk/core';

import {
  GENESIS_HASH,
  chainDocumentEvent,
} from 'src/utils/chain-document-event.util';

export type DocumentEventType =
  | 'VERSION_CREATED'
  | 'VERSION_DOWNLOADED'
  | 'VERSION_VERIFIED'
  | 'EDITOR_OPENED'
  | 'DRAFT_GENERATED'
  | 'TEMPLATE_ATTACHED'
  | 'STATUS_CHANGED'
  | 'INTAKE_ROUTED'
  | 'APPROVAL_REQUESTED'
  | 'APPROVAL_DECIDED'
  | 'RENEWAL_DECIDED'
  | 'OBLIGATION_UPDATED'
  | 'EXPORT_CREATED'
  | 'LOG_EXPORTED'
  | 'EXTRACTION_PROPOSED'
  | 'EXTRACTION_DECIDED'
  | 'REQUEST_RECEIVED'
  | 'MODEL_CALL'
  | 'COUNTERPARTY_MERGED';

export type RecordDocumentEventInput = {
  eventType: DocumentEventType;
  name: string;
  actor?: string;
  /** Workspace member behind the actor, kept in the detail so the name can be re-resolved later. */
  actorMemberId?: string | null;
  contractId?: string | null;
  documentVersionId?: string | null;
  detail?: Record<string, unknown>;
};

/**
 * Appends one event to the workspace-wide chain. Reads the current head, hashes the new event over it,
 * writes it as the app. The app's role can create events and nothing else, so the log is append-only
 * from every side. `sequence` is unique, so concurrent writers serialise by retrying.
 */
const MAX_ATTEMPTS = 6;

const isSequenceCollision = (error: unknown): boolean =>
  /unique|duplicate|already exists/i.test(
    error instanceof Error ? error.message : String(error),
  );

export const recordDocumentEvent = async (
  input: RecordDocumentEventInput,
): Promise<{ id: string; sequence: number; hash: string }> => {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await appendDocumentEvent(input);
    } catch (error) {
      // `sequence` is unique: two writers racing for the same slot lose one insert, which re-reads the head and tries again.
      if (!isSequenceCollision(error) || attempt >= MAX_ATTEMPTS) throw error;
      await new Promise((resolve) =>
        setTimeout(resolve, 25 * attempt + Math.floor(Math.random() * 50)),
      );
    }
  }
};

const appendDocumentEvent = async (
  input: RecordDocumentEventInput,
): Promise<{ id: string; sequence: number; hash: string }> => {
  const client = new CoreApiClient({ runAs: 'application' });
  const head = await client.query({
    documentEvents: {
      __args: { orderBy: [{ sequence: 'DescNullsLast' }], first: 1 },
      edges: { node: { sequence: true, hash: true } },
    },
  });
  const last = head.documentEvents?.edges?.[0]?.node;
  const sequence = (last?.sequence ?? 0) + 1;
  const previousHash = last?.hash ?? GENESIS_HASH;
  const chained = {
    sequence,
    previousHash,
    eventType: input.eventType,
    occurredAt: new Date().toISOString(),
    actor: input.actor ?? 'application',
    contractId: input.contractId ?? null,
    documentVersionId: input.documentVersionId ?? null,
    detail: JSON.stringify({
      ...(input.detail ?? {}),
      ...(input.actorMemberId ? { actorMemberId: input.actorMemberId } : {}),
    }),
  };
  const hash = chainDocumentEvent(chained);
  const created = await client.mutation({
    createDocumentEvent: {
      __args: {
        data: {
          name: input.name,
          eventType: chained.eventType,
          occurredAt: chained.occurredAt,
          actor: chained.actor,
          detail: chained.detail,
          sequence,
          previousHash,
          hash,
          ...(chained.contractId ? { contractId: chained.contractId } : {}),
          ...(chained.documentVersionId
            ? { documentVersionId: chained.documentVersionId }
            : {}),
        },
      },
      id: true,
    },
  });
  const id = created.createDocumentEvent?.id;
  if (!id) throw new Error('Document event was not created');
  return { id, sequence, hash };
};
