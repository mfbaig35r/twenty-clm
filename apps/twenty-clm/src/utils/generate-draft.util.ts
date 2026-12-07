import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { randomUUID } from 'node:crypto';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { createS3Client } from 'src/s3-client/create-s3-client';
import { buildStorageKey } from 'src/utils/build-storage-key.util';
import { buildTemplateContext } from 'src/utils/build-template-context.util';
import { type ActorDescription } from 'src/utils/describe-actor.util';
import { readStorageConfig } from 'src/utils/read-storage-config.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { renderDocxTemplate } from 'src/utils/render-docx-template.util';
import { storeDocumentVersion } from 'src/utils/store-document-version.util';
import { notFoundAs } from 'src/utils/not-found-as.util';
import { readObjectBytes } from 'src/utils/read-object-bytes.util';

const DOCX =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export class DraftError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

export type DraftResult = {
  documentVersionId: string;
  versionNumber: number;
  name: string;
  templateId: string;
  templateName: string;
};

/**
 * DRF-1 core: fill a Template's .docx from the Contract record and store the result as the next version.
 * Picks the contract's own template when none is given, else the first active template of the same type.
 * Shared by the route, the workflow action and the NDA self-service flow. Runs as the app; callers authorize.
 */
export const generateDraft = async (
  contractId: string,
  templateIdInput: string | undefined,
  actor: ActorDescription,
): Promise<DraftResult> => {
  const client = new CoreApiClient({ runAs: 'application' });
  const { contract } = await client
    .query({
      contract: {
        __args: { filter: { id: { eq: contractId } } },
        id: true,
        name: true,
        status: true,
        contractType: true,
        templateId: true,
        value: { amountMicros: true, currencyCode: true },
        effectiveDate: true,
        endDate: true,
        noticePeriodDays: true,
        autoRenew: true,
        governingLaw: true,
        summary: true,
        counterparty: { name: true },
        counterpartyContact: { name: { firstName: true, lastName: true } },
        owner: { name: { firstName: true, lastName: true } },
      },
    })
    .catch((error) => notFoundAs(error, { contract: null }));
  if (!contract) throw new DraftError('Contract not found', 404);

  const templateId = templateIdInput ?? contract.templateId ?? undefined;
  const { templates } = await client.query({
    templates: {
      __args: {
        filter: templateId
          ? { id: { eq: templateId } }
          : {
              isActive: { eq: true },
              contractType: { eq: contract.contractType ?? 'OTHER' },
            },
        first: 1,
      },
      edges: { node: { id: true, name: true, storageKey: true } },
    },
  });
  const template = templates?.edges?.[0]?.node;
  if (!template?.storageKey)
    throw new DraftError(
      templateId
        ? 'Template has no file attached'
        : `No active template for type ${contract.contractType}`,
      404,
    );

  const storage = readStorageConfig();
  const s3 = createS3Client(storage, 'internal');
  const source = await s3.send(
    new GetObjectCommand({
      Bucket: storage.bucketVersions,
      Key: template.storageKey,
    }),
  );
  const rendered = renderDocxTemplate(
    await readObjectBytes(source, template.storageKey),
    buildTemplateContext(
      contract as Parameters<typeof buildTemplateContext>[0],
    ),
  );

  const fileName = `${(contract.name ?? 'Contract').replace(/[\\/:*?"<>|]+/g, ' ').trim()}.docx`;
  const storageKey = buildStorageKey(contract.id, fileName, randomUUID());
  await s3.send(
    new PutObjectCommand({
      Bucket: storage.bucketVersions,
      Key: storageKey,
      Body: rendered,
      ContentType: DOCX,
    }),
  );

  const version = await storeDocumentVersion(s3, storage, {
    ...actor,
    contractId: contract.id,
    storageKey,
    fileName,
    contentType: DOCX,
    source: 'INTERNAL',
    authoringSurface: 'GENERATED',
    note: `Generated from template "${template.name}"`,
  });
  await client.mutation({
    updateContract: {
      __args: {
        id: contract.id,
        data: {
          templateId: template.id,
          ...(contract.status === 'REQUESTED' ? { status: 'DRAFT' } : {}),
        },
      },
      id: true,
    },
  });
  await recordDocumentEvent({
    eventType: 'DRAFT_GENERATED',
    name: `Draft generated from "${template.name}" · ${contract.name ?? 'contract'}`,
    ...actor,
    contractId: contract.id,
    documentVersionId: version.id,
    detail: {
      templateId: template.id,
      templateName: template.name,
      versionNumber: version.versionNumber,
    },
  });
  return {
    documentVersionId: version.id,
    versionNumber: version.versionNumber,
    name: version.name ?? fileName,
    templateId: template.id,
    templateName: template.name ?? 'Template',
  };
};
