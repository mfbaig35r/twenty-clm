import { createHmac } from 'node:crypto';

import {
  type ChainedEventInput,
  GENESIS_HASH,
  verifyEventChain,
} from 'src/utils/chain-document-event.util';

export type ExportedEvent = ChainedEventInput & {
  id: string;
  name: string;
  hash: string;
};

export type EventLogExport = {
  format: 'twenty-clm-event-log/1';
  exportedAt: string;
  fromSequence: number;
  toSequence: number;
  count: number;
  headHash: string;
  previousExportHeadHash: string | null;
  chain: { ok: boolean; brokenAtSequence: number | null };
  events: ExportedEvent[];
};

/** The daily file: the events in order, the chain check result, and the head it ends on. */
export const buildEventLogExport = (
  events: ExportedEvent[],
  previousExportHeadHash: string | null,
  exportedAt: string,
): EventLogExport => {
  const ordered = [...events].sort((a, b) => a.sequence - b.sequence);
  const last = ordered[ordered.length - 1];
  return {
    format: 'twenty-clm-event-log/1',
    exportedAt,
    fromSequence: ordered[0]?.sequence ?? 0,
    toSequence: last?.sequence ?? 0,
    count: ordered.length,
    headHash: last?.hash ?? previousExportHeadHash ?? '',
    previousExportHeadHash,
    chain: verifyEventChain(ordered, previousExportHeadHash ?? GENESIS_HASH),
    events: ordered,
  };
};

/** HMAC-SHA256 over the exact bytes written, so the file can be checked without the database. */
export const signEventLogExport = (body: string, key: Buffer): string =>
  createHmac('sha256', key).update(body).digest('hex');
