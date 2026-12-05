import { defineLogicFunction } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import { type RunContext } from 'src/types/run-context';
import { describeActor } from 'src/utils/describe-actor.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';

type UpdatedEvent = {
  recordId?: string;
  properties?: { updatedFields?: string[]; before?: { name?: string; status?: string }; after?: { name?: string; status?: string }; diff?: { status?: { before?: string; after?: string } } };
};

/** Every status move on a contract is an audit event, whoever made it: UI, API, workflow or our own functions. */
const handler = async (event: unknown, context?: RunContext) => {
  const e = event as UpdatedEvent;
  const updated = e.properties?.updatedFields ?? [];
  if (!updated.includes('status')) return { recorded: false, reason: 'status unchanged' };
  const before = e.properties?.diff?.status?.before ?? e.properties?.before?.status ?? null;
  const after = e.properties?.diff?.status?.after ?? e.properties?.after?.status ?? null;
  if (before === after) return { recorded: false, reason: 'status unchanged' };
  const name = e.properties?.after?.name ?? e.properties?.before?.name ?? 'contract';
  const recorded = await recordDocumentEvent({
    eventType: 'STATUS_CHANGED',
    name: `Status ${before ?? '?'} → ${after ?? '?'} · ${name}`,
    ...(await describeActor(event, context)),
    contractId: e.recordId ?? null,
    detail: { before, after },
  });
  return { recorded: true, ...recorded };
};

export default defineLogicFunction({
  universalIdentifier: 'b3c4d5e6-7f80-4a1b-9c2d-3e4f5a6b7c8d',
  name: 'contract-status-changed',
  description: 'Record a Document Event whenever a contract changes status',
  timeoutSeconds: 30,
  handler,
  eventTriggerSettings: { on: 'recordEvent', objectUniversalIdentifier: CLM_OBJECT.contract, action: 'updated' },
});
