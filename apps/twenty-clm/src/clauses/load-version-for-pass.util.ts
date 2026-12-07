import { type CoreApiClient } from 'twenty-client-sdk/core';

import { type VersionForPass } from 'src/types/version-for-pass';
import { notFoundAs } from 'src/utils/not-found-as.util';

/**
 * The version a pass works on, or null when there is no such version (or it has no contract, which the passes
 * treat the same way). A rate limit or an outage is rethrown rather than read as "not found".
 */
export const loadVersionForPass = async (
  client: CoreApiClient,
  documentVersionId: string,
): Promise<VersionForPass | null> => {
  const { documentVersion } = await client
    .query({
      documentVersion: {
        __args: { filter: { id: { eq: documentVersionId } } },
        id: true,
        name: true,
        contractId: true,
        versionNumber: true,
        matterId: true,
      },
    })
    .catch((error) => notFoundAs(error, { documentVersion: null }));
  if (!documentVersion?.contractId) return null;
  return {
    id: documentVersion.id,
    name: documentVersion.name ?? null,
    contractId: documentVersion.contractId,
    versionNumber: documentVersion.versionNumber ?? null,
    matterId: documentVersion.matterId ?? null,
  };
};
