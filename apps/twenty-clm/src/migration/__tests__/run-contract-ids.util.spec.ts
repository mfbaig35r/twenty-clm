import { describe, expect, it } from 'vitest';
import { type CoreApiClient } from 'twenty-client-sdk/core';

import { runContractIds } from 'src/migration/run-contract-ids.util';

describe('runContractIds', () => {
  it('lists each contract once, even when merged files share it', async () => {
    const client = {
      query: async () => ({
        migrationItems: {
          edges: [
            { node: { contractId: 'c1' } },
            { node: { contractId: 'c1' } },
            { node: { contractId: 'c2' } },
            { node: { contractId: null } },
          ],
          pageInfo: { hasNextPage: false, endCursor: null },
        },
      }),
    } as unknown as CoreApiClient;
    expect(await runContractIds(client, 'run-1')).toEqual(['c1', 'c2']);
  });
});
