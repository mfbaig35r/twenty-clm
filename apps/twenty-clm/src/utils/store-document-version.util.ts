import { GetObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import { createHash } from 'node:crypto';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { type StorageConfig } from 'src/types/storage-config';
import { extractDocumentText } from 'src/utils/extract-document-text.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { versionLabel } from 'src/utils/version-label.util';

type StoreInput = {
  contractId: string;
  storageKey: string;
  fileName: string;
  contentType: string;
  source: 'INTERNAL' | 'COUNTERPARTY' | 'EXPORTED' | 'SIGNED' | 'UNKNOWN';
  authoringSurface:
    | 'UPLOAD'
    | 'GENERATED'
    | 'WORD_ADDIN'
    | 'BROWSER_EDITOR'
    | 'SIGNATURE'
    | 'MIGRATION';
  note: string;
  /** Who caused the version; defaults to the app itself. */
  actor?: string;
  actorMemberId?: string | null;
};

type StoredVersion = {
  id: string;
  name: string;
  versionNumber: number;
  sha256: string;
  sizeBytes: number;
};

/**
 * The one way a Document Version comes into being: read the stored object back, hash it,
 * extract its text for search, take the next number for the contract, write the record as the app.
 */
export const storeDocumentVersion = async (
  s3: S3Client,
  config: StorageConfig,
  input: StoreInput,
): Promise<StoredVersion> => {
  const object = await s3.send(
    new GetObjectCommand({
      Bucket: config.bucketVersions,
      Key: input.storageKey,
    }),
  );
  if (!object.Body)
    throw new Error('Uploaded object not found in the versions bucket');

  // Buffer once: contracts are small, and the same bytes feed the hash and the search text.
  const bytes = Buffer.from(await object.Body.transformToByteArray());
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const sizeBytes = bytes.length;
  const extractedText = await extractDocumentText(
    bytes,
    input.contentType,
    input.fileName,
  );
  const client = new CoreApiClient({ runAs: 'application' });
  // The contract's matter rides on the version so row-level walls set by matter reach it.
  const { contract: owner } = await client.query({
    contract: {
      __args: { filter: { id: { eq: input.contractId } } },
      matterId: true,
    },
  });
  const existing = await client.query({
    documentVersions: {
      __args: {
        filter: { contractId: { eq: input.contractId } },
        orderBy: [{ versionNumber: 'DescNullsLast' }],
        first: 1,
      },
      edges: { node: { versionNumber: true } },
    },
  });
  const versionNumber =
    (existing.documentVersions?.edges?.[0]?.node?.versionNumber ?? 0) + 1;

  const created = await client.mutation({
    createDocumentVersion: {
      __args: {
        data: {
          name: versionLabel(versionNumber, input.fileName),
          versionNumber,
          fileName: input.fileName,
          fileType: input.contentType,
          sizeBytes,
          storageKey: input.storageKey,
          sha256,
          source: input.source,
          authoringSurface: input.authoringSurface,
          note: input.note,
          extractedText,
          contractId: input.contractId,
          matterId: owner?.matterId ?? undefined,
          uploadedById: input.actorMemberId ?? undefined,
        },
      },
      id: true,
      name: true,
      versionNumber: true,
      sha256: true,
      sizeBytes: true,
    },
  });

  const stored = created.createDocumentVersion as StoredVersion;
  await recordDocumentEvent({
    eventType: 'VERSION_CREATED',
    name: `Version created · ${stored.name}`,
    actor: input.actor,
    actorMemberId: input.actorMemberId,
    contractId: input.contractId,
    documentVersionId: stored.id,
    detail: {
      versionNumber,
      fileName: input.fileName,
      sha256,
      sizeBytes,
      source: input.source,
      authoringSurface: input.authoringSurface,
    },
  });

  return stored;
};
