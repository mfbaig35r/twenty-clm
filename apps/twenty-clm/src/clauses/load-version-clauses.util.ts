import { type CoreApiClient } from 'twenty-client-sdk/core';

import { type ClauseRow } from 'src/types/clause-row';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';

/** Every clause of a version in document order, normalised once so each pass reads the same rows. */
export const loadVersionClauses = async (
  client: CoreApiClient,
  documentVersionId: string,
): Promise<ClauseRow[]> => {
  const edges = await pageAll((after) =>
    client
      .query({
        documentClauses: {
          __args: {
            filter: { documentVersionId: { eq: documentVersionId } },
            orderBy: [{ ordinal: 'AscNullsLast' }],
            first: PAGE,
            after,
          },
          edges: {
            node: {
              id: true,
              ordinal: true,
              level: true,
              clausePath: true,
              number: true,
              heading: true,
              text: true,
              sha256: true,
              clauseType: true,
              typeSource: true,
              subject: true,
              summary: true,
            },
          },
          pageInfo: PAGE_INFO,
        },
      })
      .then((r) => r.documentClauses),
  );
  return edges.map(({ node }) => ({
    id: node.id,
    ordinal: node.ordinal ?? 0,
    level: node.level ?? 1,
    clausePath: node.clausePath ?? '',
    number: node.number || null,
    heading: node.heading || null,
    text: node.text ?? '',
    sha256: node.sha256 ?? '',
    clauseType: node.clauseType ?? 'OTHER',
    typeSource: node.typeSource ?? 'RULES',
    subject: node.subject || null,
    summary: node.summary || null,
  }));
};
