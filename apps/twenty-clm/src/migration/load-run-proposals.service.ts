import { type CoreApiClient } from 'twenty-client-sdk/core';

import { type ReviewProposal } from 'src/types/field-review';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';

/** Every extraction proposal on the given contracts, as the run review reads them. */
export const loadRunProposals = async (
  client: CoreApiClient,
  contractIds: readonly string[],
): Promise<(ReviewProposal & { field: string; autoAccepted: boolean })[]> => {
  const out: (ReviewProposal & { field: string; autoAccepted: boolean })[] = [];
  for (let i = 0; i < contractIds.length; i += 100) {
    const chunk = contractIds.slice(i, i + 100);
    const edges = await pageAll((after) =>
      client
        .query({
          extractionProposals: {
            __args: {
              filter: { contractId: { in: chunk } },
              first: PAGE,
              after,
            },
            edges: {
              node: {
                id: true,
                contractId: true,
                contractField: true,
                proposedValue: true,
                currentValue: true,
                confidence: true,
                verification: true,
                quote: true,
                status: true,
                autoAccepted: true,
                contract: { name: true },
              },
            },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.extractionProposals),
    );
    for (const { node } of edges)
      out.push({
        id: node.id,
        contractId: node.contractId ?? '',
        contractName: node.contract?.name ?? '',
        field: node.contractField ?? '',
        proposedValue: node.proposedValue ?? '',
        currentValue: node.currentValue ?? '',
        confidence: node.confidence ?? null,
        verification: node.verification ?? null,
        quote: node.quote ?? '',
        status: node.status ?? 'PROPOSED',
        autoAccepted: node.autoAccepted ?? false,
      });
  }
  return out;
};
