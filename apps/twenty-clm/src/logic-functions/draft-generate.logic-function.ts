import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { randomUUID } from 'node:crypto';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { createS3Client } from 'src/s3-client/create-s3-client';
import { buildStorageKey } from 'src/utils/build-storage-key.util';
import { buildTemplateContext } from 'src/utils/build-template-context.util';
import { readStorageConfig } from 'src/utils/read-storage-config.util';
import { renderDocxTemplate } from 'src/utils/render-docx-template.util';
import { type RunContext } from 'src/types/run-context';
import { describeActor } from 'src/utils/describe-actor.util';
import { assertCallerCanUpdate, CallerForbiddenError, forbiddenResponse } from 'src/utils/assert-caller-can-update.util';
import { routeBody } from 'src/utils/route-body.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { storeDocumentVersion } from 'src/utils/store-document-version.util';

type Input = { contractId?: string; templateId?: string };
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const bad = (message: string, status = 400) => new Response(JSON.stringify({ error: message }), { status, headers: { 'content-type': 'application/json' } });

/**
 * DRF-1: fill a Template's .docx from the Contract record and store the result as the next version.
 * Reachable as POST /s/drafts/generate and as the "Generate draft" workflow action.
 * Picks the contract's own template when none is given, else the first active template of the same type.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const input = routeBody<Input>(event);
  if (!input.contractId) return bad('contractId is required');

  const client = new CoreApiClient({ runAs: 'application' });
  const { contract } = await client.query({
    contract: {
      __args: { filter: { id: { eq: input.contractId } } },
      id: true, name: true, status: true, contractType: true, templateId: true,
      value: { amountMicros: true, currencyCode: true }, effectiveDate: true, endDate: true, noticePeriodDays: true, autoRenew: true, governingLaw: true, summary: true,
      counterparty: { name: true }, counterpartyContact: { name: { firstName: true, lastName: true } }, owner: { name: { firstName: true, lastName: true } },
    },
  }).catch(() => ({ contract: null }));
  if (!contract) return bad('Contract not found', 404);
  try {
    await assertCallerCanUpdate(event, 'contract', contract.id);
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    throw error;
  }

  const templateId = input.templateId ?? contract.templateId ?? undefined;
  const { templates } = await client.query({
    templates: {
      __args: {
        filter: templateId ? { id: { eq: templateId } } : { isActive: { eq: true }, contractType: { eq: contract.contractType ?? 'OTHER' } },
        first: 1,
      },
      edges: { node: { id: true, name: true, storageKey: true, variables: true } },
    },
  });
  const template = templates?.edges?.[0]?.node;
  if (!template?.storageKey) return bad(templateId ? 'Template has no file attached' : `No active template for type ${contract.contractType}`, 404);

  const storage = readStorageConfig();
  const s3 = createS3Client(storage, 'internal');
  const source = await s3.send(new GetObjectCommand({ Bucket: storage.bucketVersions, Key: template.storageKey }));
  const rendered = renderDocxTemplate(Buffer.from(await source.Body!.transformToByteArray()), buildTemplateContext(contract as Parameters<typeof buildTemplateContext>[0]));

  const fileName = `${(contract.name ?? 'Contract').replace(/[\\/:*?"<>|]+/g, ' ').trim()}.docx`;
  const storageKey = buildStorageKey(contract.id, fileName, randomUUID());
  await s3.send(new PutObjectCommand({ Bucket: storage.bucketVersions, Key: storageKey, Body: rendered, ContentType: DOCX }));

  const version = await storeDocumentVersion(s3, storage, {
    ...(await describeActor(event, context)),
    contractId: contract.id, storageKey, fileName, contentType: DOCX, source: 'INTERNAL', authoringSurface: 'GENERATED',
    note: `Generated from template "${template.name}"`,
  });

  await client.mutation({
    updateContract: { __args: { id: contract.id, data: { templateId: template.id, ...(contract.status === 'REQUESTED' ? { status: 'DRAFT' } : {}) } }, id: true },
  });

  await recordDocumentEvent({
    eventType: 'DRAFT_GENERATED',
    name: `Draft generated from "${template.name}" · ${contract.name ?? 'contract'}`,
    ...(await describeActor(event, context)),
    contractId: contract.id,
    documentVersionId: version.id,
    detail: { templateId: template.id, templateName: template.name, versionNumber: version.versionNumber },
  });

  return { documentVersionId: version.id, versionNumber: version.versionNumber, name: version.name, templateId: template.id, templateName: template.name };
};

export default defineLogicFunction({
  universalIdentifier: '78fbe0ce-e8c4-456a-a986-2f78ab8a5459',
  name: 'draft-generate',
  description: 'Generate a first draft .docx from a Template filled with the Contract fields, stored as the next version',
  timeoutSeconds: 120,
  handler,
  httpRouteTriggerSettings: { path: '/drafts/generate', httpMethod: 'POST', isAuthRequired: true },
  workflowActionTriggerSettings: {
    label: 'Generate draft from template',
    icon: 'IconTemplate',
    inputSchema: [
      { type: 'string', label: 'Contract id' },
      { type: 'string', label: 'Template id (optional)' },
    ],
  },
});
