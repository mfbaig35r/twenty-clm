import { describe, expect, it } from 'vitest';

import { mergeVersionOrder } from 'src/migration/merge-version-order.util';

describe('mergeVersionOrder', () => {
  it('numbers by creation, the executed copy last', () => {
    expect(
      mergeVersionOrder(
        [
          {
            id: 'signed',
            createdAt: '2026-12-16T10:00:00Z',
            name: 'v1 · MSA (signed).pdf',
          },
          {
            id: 'draft2',
            createdAt: '2026-12-16T10:02:00Z',
            name: 'v1 · MSA v2.docx',
          },
          {
            id: 'draft1',
            createdAt: '2026-12-16T10:01:00Z',
            name: 'v1 · MSA v1.docx',
          },
        ],
        'signed',
      ),
    ).toEqual([
      { id: 'draft1', versionNumber: 1, name: 'v1 · MSA v1.docx' },
      { id: 'draft2', versionNumber: 2, name: 'v2 · MSA v2.docx' },
      { id: 'signed', versionNumber: 3, name: 'v3 · MSA (signed).pdf' },
    ]);
  });

  it('keeps creation order when no copy is the executed one', () => {
    expect(
      mergeVersionOrder(
        [
          { id: 'b', createdAt: '2026-12-16T10:02:00Z', name: null },
          { id: 'a', createdAt: '2026-12-16T10:01:00Z', name: 'v1 · A.docx' },
        ],
        null,
      ).map((v) => v.id),
    ).toEqual(['a', 'b']);
  });
});
