import { createHash } from 'node:crypto';

/** The hash the first event chains from. */
export const GENESIS_HASH = '0'.repeat(64);

export type ChainedEventInput = {
  sequence: number;
  previousHash: string;
  eventType: string;
  occurredAt: string;
  actor: string;
  contractId: string | null;
  documentVersionId: string | null;
  detail: string;
};

/** Stable serialisation: sorted keys, no whitespace, so the same event always hashes the same. */
export const canonicalEvent = (input: ChainedEventInput): string =>
  JSON.stringify(
    Object.fromEntries(
      Object.entries(input).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    ),
  );

/** SHA-256 over the canonical event, which includes the previous hash: tampering with any event breaks every later one. */
export const chainDocumentEvent = (input: ChainedEventInput): string =>
  createHash('sha256').update(canonicalEvent(input)).digest('hex');

type StoredEvent = ChainedEventInput & { hash: string };

/** Walks events in sequence order from a known head (the genesis hash, or the previous export's head) and reports the first break, if any. */
export const verifyEventChain = (
  events: StoredEvent[],
  startHash: string = GENESIS_HASH,
): { ok: boolean; brokenAtSequence: number | null } => {
  let previous = startHash;
  for (const event of events) {
    // Only the chained fields count; callers may pass richer records.
    const input: ChainedEventInput = {
      sequence: event.sequence,
      previousHash: event.previousHash,
      eventType: event.eventType,
      occurredAt: event.occurredAt,
      actor: event.actor,
      contractId: event.contractId,
      documentVersionId: event.documentVersionId,
      detail: event.detail,
    };
    if (
      input.previousHash !== previous ||
      chainDocumentEvent(input) !== event.hash
    )
      return { ok: false, brokenAtSequence: event.sequence };
    previous = event.hash;
  }
  return { ok: true, brokenAtSequence: null };
};
