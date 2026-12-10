import { CoreApiClient } from 'twenty-client-sdk/core';

import { type ActorDescription } from 'src/utils/describe-actor.util';
import { asCaller } from 'src/utils/assert-caller-can-update.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { notFoundAs } from 'src/utils/not-found-as.util';

export class ApprovalError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

export type OpenApprovalOptions = {
  approverId?: string | null;
  documentVersionId?: string | null;
  step?: number;
};
export type OpenApprovalResult = {
  approvalId: string;
  name: string;
  step: number;
  contractId: string;
  documentVersionId: string | null;
  contractStatus: 'PENDING_APPROVAL';
};

/**
 * APP-1 core: open an approval step on a contract (latest version by default) and move it to Pending approval.
 * Reads as the app; the approval and the contract are written with `writer`, the caller's own client, so the
 * caller's role decides at the write. Without a writer (the shipped workflow, the app's own runs) the app writes.
 */
export const openApproval = async (
  contractId: string,
  options: OpenApprovalOptions,
  actor: ActorDescription,
  writer?: CoreApiClient,
): Promise<OpenApprovalResult> => {
  const client = new CoreApiClient({ runAs: 'application' });
  const write = writer ?? client;
  const { contract } = await client
    .query({
      contract: {
        __args: { filter: { id: { eq: contractId } } },
        id: true,
        name: true,
        status: true,
        documentVersions: {
          __args: { orderBy: [{ versionNumber: 'DescNullsLast' }], first: 1 },
          edges: { node: { id: true } },
        },
        approvals: { __args: { first: 100 }, edges: { node: { step: true } } },
      },
    })
    .catch((error) => notFoundAs(error, { contract: null }));
  if (!contract) throw new ApprovalError('Contract not found', 404);

  const documentVersionId =
    options.documentVersionId ??
    contract.documentVersions?.edges?.[0]?.node?.id ??
    null;
  const existingSteps = (contract.approvals?.edges ?? []).map(
    (e) => e.node.step ?? 0,
  );
  const step =
    options.step ?? (existingSteps.length ? Math.max(...existingSteps) + 1 : 1);
  const created = await asCaller('approval', () =>
    write.mutation({
      createApproval: {
        __args: {
          data: {
            name: `Approval ${step} · ${contract.name ?? 'contract'}`,
            step,
            decision: 'PENDING',
            comment: '',
            contractId: contract.id,
            ...(documentVersionId ? { documentVersionId } : {}),
            ...(options.approverId ? { approverId: options.approverId } : {}),
          },
        },
        id: true,
        name: true,
        step: true,
      },
    }),
  );
  if (contract.status !== 'PENDING_APPROVAL')
    await asCaller('contract', () =>
      write.mutation({
        updateContract: {
          __args: { id: contract.id, data: { status: 'PENDING_APPROVAL' } },
          id: true,
        },
      }),
    );
  const approval = created.createApproval;
  if (!approval) throw new ApprovalError('Approval could not be created', 500);
  await recordDocumentEvent({
    eventType: 'APPROVAL_REQUESTED',
    name: `Approval ${step} requested · ${contract.name ?? 'contract'}`,
    ...actor,
    contractId: contract.id,
    documentVersionId,
    detail: {
      approvalId: approval.id,
      step,
      approverId: options.approverId ?? null,
    },
  });
  return {
    approvalId: approval.id,
    name: approval.name ?? '',
    step,
    contractId: contract.id,
    documentVersionId,
    contractStatus: 'PENDING_APPROVAL',
  };
};
