import { describe, expect, it } from 'vitest';

import {
  buildEventLogExport,
  signEventLogExport,
} from 'src/utils/build-event-log-export.util';
import {
  GENESIS_HASH,
  chainDocumentEvent,
  verifyEventChain,
} from 'src/utils/chain-document-event.util';

const base = {
  eventType: 'VERSION_CREATED',
  occurredAt: '2026-12-04T10:00:00.000Z',
  actor: 'u1',
  contractId: 'c1',
  documentVersionId: 'v1',
  detail: '{"versionNumber":1}',
};

const chain = (n: number) => {
  const events = [];
  let previousHash = GENESIS_HASH;
  for (let sequence = 1; sequence <= n; sequence += 1) {
    const input = { ...base, sequence, previousHash };
    const hash = chainDocumentEvent(input);
    events.push({
      ...input,
      hash,
      id: `e${sequence}`,
      name: `event ${sequence}`,
    });
    previousHash = hash;
  }
  return events;
};

describe('chainDocumentEvent', () => {
  it('is deterministic and independent of key order', () => {
    const a = chainDocumentEvent({
      ...base,
      sequence: 1,
      previousHash: GENESIS_HASH,
    });
    const b = chainDocumentEvent({
      previousHash: GENESIS_HASH,
      sequence: 1,
      ...base,
    });
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it('changes when any field changes', () => {
    const a = chainDocumentEvent({
      ...base,
      sequence: 1,
      previousHash: GENESIS_HASH,
    });
    const b = chainDocumentEvent({
      ...base,
      sequence: 1,
      previousHash: GENESIS_HASH,
      actor: 'u2',
    });
    expect(a).not.toBe(b);
  });
});

describe('verifyEventChain', () => {
  it('accepts an intact chain and an empty one', () => {
    expect(verifyEventChain(chain(5))).toEqual({
      ok: true,
      brokenAtSequence: null,
    });
    expect(verifyEventChain([])).toEqual({ ok: true, brokenAtSequence: null });
  });

  it('reports the first event whose content or link was altered', () => {
    const tampered = chain(5);
    tampered[2] = { ...tampered[2], detail: '{"versionNumber":99}' };
    expect(verifyEventChain(tampered)).toEqual({
      ok: false,
      brokenAtSequence: 3,
    });
    const relinked = chain(4).filter((e) => e.sequence !== 2);
    expect(verifyEventChain(relinked)).toEqual({
      ok: false,
      brokenAtSequence: 3,
    });
  });
});

describe('buildEventLogExport', () => {
  it('verifies a later file from the previous export head, not from genesis', () => {
    const events = chain(6);
    const first = buildEventLogExport(
      events.slice(0, 3),
      null,
      '2026-12-05T07:00:00.000Z',
    );
    const second = buildEventLogExport(
      events.slice(3),
      first.headHash,
      '2026-12-06T07:00:00.000Z',
    );
    expect(second.chain).toEqual({ ok: true, brokenAtSequence: null });
    expect(
      buildEventLogExport(events.slice(3), null, '2026-12-06T07:00:00.000Z')
        .chain.ok,
    ).toBe(false);
  });

  it('orders events, carries the head forward and signs the exact bytes', () => {
    const events = chain(3);
    const file = buildEventLogExport(
      [events[2], events[0], events[1]],
      null,
      '2026-12-05T07:00:00.000Z',
    );
    expect(file.fromSequence).toBe(1);
    expect(file.toSequence).toBe(3);
    expect(file.headHash).toBe(events[2].hash);
    expect(file.chain.ok).toBe(true);
    const body = JSON.stringify(file);
    const key = Buffer.alloc(32, 7);
    expect(signEventLogExport(body, key)).toBe(signEventLogExport(body, key));
    expect(signEventLogExport(body, key)).not.toBe(
      signEventLogExport(body + ' ', key),
    );
  });
});
