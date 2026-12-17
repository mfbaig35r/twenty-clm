import { CoreApiClient } from 'twenty-client-sdk/core';

import {
  type ChainedEventInput,
  GENESIS_HASH,
  chainDocumentEvent,
} from 'src/utils/chain-document-event.util';
import { errorMessage } from 'src/utils/error-message.util';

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
  | 'COUNTERPARTY_MERGED'
  | 'CLAUSES_RECUT'
  | 'COUNTERPARTY_LINKED'
  | 'CONTRACTS_MERGED'
  | 'CONTRACT_LINKED';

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

/** The current head of the chain: the last event's sequence and hash, or null for an empty log. */
export type ChainHead = { sequence: number; hash: string } | null;

const MAX_ATTEMPTS = 6;

/** `sequence` is unique: two writers racing for the same slot lose one insert, which Twenty reports as a duplicate. */
export const isSequenceCollision = (error: unknown): boolean =>
  /unique|duplicate|already exists/i.test(errorMessage(error));

/** The next event chained onto the head: its sequence, the hash it links back to, and its own hash. Pure. */
export const chainNextEvent = (
  input: RecordDocumentEventInput,
  head: ChainHead,
  occurredAt: string,
): { chained: ChainedEventInput; hash: string } => {
  const chained: ChainedEventInput = {
    sequence: (head?.sequence ?? 0) + 1,
    previousHash: head?.hash ?? GENESIS_HASH,
    eventType: input.eventType,
    occurredAt,
    actor: input.actor ?? 'application',
    contractId: input.contractId ?? null,
    documentVersionId: input.documentVersionId ?? null,
    detail: JSON.stringify({
      ...(input.detail ?? {}),
      ...(input.actorMemberId ? { actorMemberId: input.actorMemberId } : {}),
    }),
  };
  return { chained, hash: chainDocumentEvent(chained) };
};

/**
 * Appends one event to the workspace-wide chain. Reads the current head, hashes the new event over it,
 * writes it as the app. The app's role can create events and nothing else, so the log is append-only
 * from every side. `sequence` is unique, so concurrent writers serialise by retrying.
 */
export const recordDocumentEvent = async (
  input: RecordDocumentEventInput,
  /** The app's client by default; tests and callers that already hold one pass it in. */
  client: CoreApiClient = new CoreApiClient({ runAs: 'application' }),
): Promise<{ id: string; sequence: number; hash: string }> => {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await appendDocumentEvent(input, client);
    } catch (error) {
      // A lost race re-reads the head and tries again; anything else is the caller's.
      if (!isSequenceCollision(error) || attempt >= MAX_ATTEMPTS) throw error;
      await new Promise((resolve) =>
        setTimeout(resolve, 25 * attempt + Math.floor(Math.random() * 50)),
      );
    }
  }
};

const appendDocumentEvent = async (
  input: RecordDocumentEventInput,
  client: CoreApiClient,
): Promise<{ id: string; sequence: number; hash: string }> => {
  const headQuery = await client.query({
    documentEvents: {
      __args: { orderBy: [{ sequence: 'DescNullsLast' }], first: 1 },
      edges: { node: { sequence: true, hash: true } },
    },
  });
  const last = headQuery.documentEvents?.edges?.[0]?.node;
  const head: ChainHead =
    last && last.sequence !== null && last.sequence !== undefined && last.hash
      ? { sequence: last.sequence, hash: last.hash }
      : null;
  const { chained, hash } = chainNextEvent(
    input,
    head,
    new Date().toISOString(),
  );
  const created = await client.mutation({
    createDocumentEvent: {
      __args: {
        data: {
          name: input.name,
          // The generated client lags an apply that adds an event type, and the apply refuses code that does not
          // typecheck against it (docs/upstream-asks.md, ask 7): the union above is the source of truth.
          eventType: input.eventType as never,
          occurredAt: chained.occurredAt,
          actor: chained.actor,
          detail: chained.detail,
          sequence: chained.sequence,
          previousHash: chained.previousHash,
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
  return { id, sequence: chained.sequence, hash };
};
