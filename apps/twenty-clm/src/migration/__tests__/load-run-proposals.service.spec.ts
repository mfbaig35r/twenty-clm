import { describe, expect, it } from 'vitest';
import { type CoreApiClient } from 'twenty-client-sdk/core';

import { loadRunProposals } from 'src/migration/load-run-proposals.service';

describe('loadRunProposals', () => {
  it('reads proposals in chunks of contracts and fills gaps with defaults', async () => {
    const chunks: number[] = [];
    const client = {
      query: async (q: {
        extractionProposals: {
          __args: { filter: { contractId: { in: string[] } } };
        };
      }) => {
        chunks.push(q.extractionProposals.__args.filter.contractId.in.length);
        return {
          extractionProposals: {
            edges: [
              {
                node: {
                  id: 'p1',
                  contractId: 'c1',
                  contractField: 'endDate',
                  proposedValue: '2026-12-31',
                  currentValue: null,
                  confidence: 0.97,
                  verification: 'VERIFIED',
                  quote: null,
                  status: null,
                  autoAccepted: null,
                  contract: { name: 'MSA' },
                },
              },
            ],
            pageInfo: { hasNextPage: false, endCursor: null },
          },
        };
      },
    } as unknown as CoreApiClient;
    const ids = Array.from({ length: 150 }, (_, i) => `c${i}`);
    const rows = await loadRunProposals(client, ids);
    expect(chunks).toEqual([100, 50]);
    expect(rows[0]).toEqual({
      id: 'p1',
      contractId: 'c1',
      contractName: 'MSA',
      field: 'endDate',
      proposedValue: '2026-12-31',
      currentValue: '',
      confidence: 0.97,
      verification: 'VERIFIED',
      quote: '',
      status: 'PROPOSED',
      autoAccepted: false,
    });
  });
});
