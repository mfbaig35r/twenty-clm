import { describe, expect, it } from 'vitest';

import {
  chainDocumentEvent,
  GENESIS_HASH,
} from 'src/utils/chain-document-event.util';
import {
  chainNextEvent,
  isSequenceCollision,
} from 'src/utils/record-document-event.util';

describe('chainNextEvent', () => {
  const input = {
    eventType: 'MODEL_CALL' as const,
    name: 'Model call',
    contractId: 'c1',
    detail: { ms: 12 },
    actorMemberId: 'm1',
  };

  it('starts the chain at sequence 1 from the genesis hash', () => {
    const { chained, hash } = chainNextEvent(
      input,
      null,
      '2026-12-07T10:00:00.000Z',
    );
    expect(chained.sequence).toBe(1);
    expect(chained.previousHash).toBe(GENESIS_HASH);
    expect(chained.actor).toBe('application');
    expect(chained.documentVersionId).toBeNull();
    expect(JSON.parse(chained.detail)).toEqual({ ms: 12, actorMemberId: 'm1' });
    expect(hash).toBe(chainDocumentEvent(chained));
  });

  it('links the next event to the head it was given, so the hash changes when the head does', () => {
    const at = '2026-12-07T10:00:01.000Z';
    const a = chainNextEvent(input, { sequence: 41, hash: 'a'.repeat(64) }, at);
    const b = chainNextEvent(input, { sequence: 41, hash: 'b'.repeat(64) }, at);
    expect(a.chained.sequence).toBe(42);
    expect(a.chained.previousHash).toBe('a'.repeat(64));
    expect(a.hash).not.toBe(b.hash);
    expect(
      chainNextEvent(input, { sequence: 41, hash: 'a'.repeat(64) }, at).hash,
    ).toBe(a.hash);
  });
});

describe('isSequenceCollision', () => {
  it('recognises the unique-constraint wording and nothing else, so only a lost race is retried', () => {
    expect(
      isSequenceCollision(
        new Error('duplicate key value violates unique constraint'),
      ),
    ).toBe(true);
    expect(isSequenceCollision('Record already exists')).toBe(true);
    expect(isSequenceCollision(new Error('Rate limit exceeded'))).toBe(false);
    expect(isSequenceCollision(new Error('fetch failed'))).toBe(false);
  });
});
