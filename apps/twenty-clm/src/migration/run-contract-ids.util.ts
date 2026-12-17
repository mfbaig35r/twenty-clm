import { type CoreApiClient } from 'twenty-client-sdk/core';

import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';

/** The contracts a run's files became, once each (after a merge several files share one). */
export const runContractIds = async (
  client: CoreApiClient,
  runId: string,
): Promise<string[]> => {
  const items = await pageAll((after) =>
    client
      .query({
        migrationItems: {
          __args: {
            filter: {
              migrationRunId: { eq: runId },
              outcome: { eq: 'CREATED' },
            },
            first: PAGE,
            after,
          },
          edges: { node: { contractId: true } },
          pageInfo: PAGE_INFO,
        },
      })
      .then((r) => r.migrationItems),
  );
  return [
    ...new Set(
      items.map((e) => e.node.contractId).filter((id): id is string => !!id),
    ),
  ];
};
