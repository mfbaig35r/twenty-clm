import { defineLogicFunction } from 'twenty-sdk/define';
import { Response } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { contractState } from 'src/portfolio/contract-health.util';
import { badRequest, today } from 'src/portfolio/list-envelope.util';
import { toMoney } from 'src/portfolio/money.util';
import { renewalWindow } from 'src/portfolio/renewal-window.util';
import { notFoundAs } from 'src/utils/not-found-as.util';
import { PAGE_INFO } from 'src/utils/page-all.util';
import { routeBody } from 'src/utils/route-body.util';

const INCLUDES = [
  'digest',
  'proposals',
  'obligations',
  'approvals',
  'versions',
  'deadlines',
  'actions',
] as const;
type Include = (typeof INCLUDES)[number];

type Input = {
  contractId?: string;
  detail?: 'summary' | 'full';
  include?: string[];
  /** Calendar date to compute deadlines and overdue obligations against; defaults to today (UTC). */
  asOf?: string;
};

const SECTION_LIMIT = 50;

/**
 * The operations a client could ask for on a contract, each with whether this surface allows it and why not.
 * Listing them, even while every write is unavailable, stops a model inventing an approval or a renewal.
 */
const WRITE_ACTIONS = [
  { id: 'request_approval', title: 'Open an approval step' },
  { id: 'decide_approval', title: 'Approve or reject a pending step' },
  {
    id: 'decide_renewal',
    title: 'Record a renew, renegotiate or terminate decision',
  },
  { id: 'decide_proposal', title: 'Accept or reject an extraction proposal' },
  { id: 'decide_obligation', title: 'Accept or dismiss a proposed obligation' },
  { id: 'generate_draft', title: 'Generate a draft from a template' },
] as const;

const handler = async (event: unknown) => {
  const input = routeBody<Input>(event);
  if (!input.contractId) return badRequest('contractId is required');
  const include = new Set<Include>();
  const unknownIncludes: string[] = [];
  for (const i of input.include ?? [])
    if ((INCLUDES as readonly string[]).includes(i)) include.add(i as Include);
    else unknownIncludes.push(i);
  if (unknownIncludes.length)
    return badRequest('Unknown include values', {
      unknown: unknownIncludes,
      allowed: INCLUDES,
    });
  if (input.detail === 'full') for (const i of INCLUDES) include.add(i);
  const asOf = input.asOf ?? today();

  const client = new CoreApiClient();
  const { contract } = await client
    .query({
      contract: {
        __args: { filter: { id: { eq: input.contractId } } },
        id: true,
        name: true,
        contractType: true,
        status: true,
        effectiveDate: true,
        endDate: true,
        noticePeriodDays: true,
        autoRenew: true,
        governingLaw: true,
        summary: true,
        digest: true,
        createdAt: true,
        updatedAt: true,
        value: { amountMicros: true, currencyCode: true },
        counterparty: { id: true, name: true },
        counterpartyContact: {
          id: true,
          name: { firstName: true, lastName: true },
        },
        owner: { id: true, name: { firstName: true, lastName: true } },
        matter: { id: true, name: true },
        documentVersions: {
          __args: {
            first: SECTION_LIMIT,
            orderBy: [{ versionNumber: 'DescNullsLast' }],
          },
          pageInfo: PAGE_INFO,
          edges: {
            node: {
              id: true,
              name: true,
              versionNumber: true,
              source: true,
              authoringSurface: true,
              documentIntent: true,
              sha256: true,
              clauseCount: true,
              clauseCoverage: true,
              isLocked: true,
              createdAt: true,
            },
          },
        },
      },
    })
    .catch((error) => notFoundAs(error, { contract: null }));
  if (!contract)
    return new Response(JSON.stringify({ error: 'Contract not found' }), {
      status: 404,
      headers: { 'content-type': 'application/json' },
    });

  const versions = (contract.documentVersions?.edges ?? []).map((e) => e.node);
  const latest = versions[0] ?? null;
  const contractFilter = { contractId: { eq: contract.id } };

  const [proposals, obligations, approvals] = await Promise.all([
    client.query({
      extractionProposals: {
        __args: {
          filter: { and: [contractFilter, { status: { eq: 'PROPOSED' } }] },
          first: include.has('proposals') ? SECTION_LIMIT : 1,
          orderBy: [{ createdAt: 'DescNullsLast' }],
        },
        totalCount: true,
        pageInfo: PAGE_INFO,
        edges: {
          node: {
            id: true,
            contractField: true,
            proposedValue: true,
            currentValue: true,
            verification: true,
            confidence: true,
            quote: true,
            autoAccepted: true,
            documentClause: { id: true, clausePath: true, heading: true },
            documentVersion: { id: true, versionNumber: true },
          },
        },
      },
    }),
    client.query({
      obligations: {
        __args: {
          filter: contractFilter,
          first: include.has('obligations') ? SECTION_LIMIT : 200,
          orderBy: [{ dueDate: 'AscNullsLast' }],
        },
        totalCount: true,
        pageInfo: PAGE_INFO,
        edges: {
          node: {
            id: true,
            name: true,
            kind: true,
            status: true,
            dueDate: true,
            recurrence: true,
            proposed: true,
            obligor: true,
            obligee: true,
            source: true,
            confidence: true,
            documentClause: { id: true, clausePath: true, heading: true },
          },
        },
      },
    }),
    client.query({
      approvals: {
        __args: {
          filter: contractFilter,
          first: SECTION_LIMIT,
          orderBy: [{ step: 'AscNullsLast' }],
        },
        totalCount: true,
        pageInfo: PAGE_INFO,
        edges: {
          node: {
            id: true,
            step: true,
            decision: true,
            decidedAt: true,
            approver: { id: true, name: { firstName: true, lastName: true } },
            documentVersion: { id: true, versionNumber: true, sha256: true },
          },
        },
      },
    }),
  ]);

  const obligationRows = (obligations.obligations?.edges ?? []).map(
    (e) => e.node,
  );
  const accepted = obligationRows.filter((o) => o.proposed !== true);
  const overdue = accepted.filter(
    (o) =>
      o.status === 'OVERDUE' ||
      (o.status === 'OPEN' && !!o.dueDate && o.dueDate.slice(0, 10) < asOf),
  );
  const approvalRows = (approvals.approvals?.edges ?? []).map((e) => e.node);
  const pendingApprovals = approvalRows.filter(
    (a) => a.decision === 'PENDING',
  ).length;

  const state = contractState({
    status: contract.status,
    openProposals: proposals.extractionProposals?.totalCount ?? 0,
    overdueObligations: overdue.length,
    pendingApprovals,
    latestVersion: latest
      ? {
          clauseCount: latest.clauseCount ?? null,
          clauseCoverage: latest.clauseCoverage ?? null,
        }
      : null,
    hasDigest: !!contract.digest,
    hasEndDate: !!contract.endDate,
  });

  const person = (
    p:
      | {
          name?: { firstName?: string | null; lastName?: string | null } | null;
        }
      | null
      | undefined,
  ) =>
    p?.name
      ? [p.name.firstName, p.name.lastName].filter(Boolean).join(' ') || null
      : null;

  const body: Record<string, unknown> = {
    id: contract.id,
    name: contract.name,
    contractType: contract.contractType ?? null,
    counterparty: contract.counterparty
      ? { id: contract.counterparty.id, name: contract.counterparty.name }
      : null,
    counterpartyContact: contract.counterpartyContact
      ? {
          id: contract.counterpartyContact.id,
          name: person(contract.counterpartyContact),
        }
      : null,
    owner: contract.owner
      ? { id: contract.owner.id, name: person(contract.owner) }
      : null,
    matter: contract.matter
      ? { id: contract.matter.id, name: contract.matter.name }
      : null,
    effectiveDate: contract.effectiveDate ?? null,
    endDate: contract.endDate ?? null,
    noticePeriodDays: contract.noticePeriodDays ?? null,
    autoRenew: contract.autoRenew === true,
    governingLaw: contract.governingLaw || null,
    value: toMoney(contract.value),
    /** A person's one-line description of the contract, when one was written. */
    summary: contract.summary || null,
    state,
    counts: {
      versions: versions.length,
      openProposals: proposals.extractionProposals?.totalCount ?? 0,
      obligationsAccepted: accepted.length,
      obligationsOverdue: overdue.length,
      obligationsProposed: obligationRows.length - accepted.length,
      approvalsPending: pendingApprovals,
      approvalsTotal: approvals.approvals?.totalCount ?? approvalRows.length,
    },
    latestVersion: latest
      ? {
          id: latest.id,
          name: latest.name,
          versionNumber: latest.versionNumber ?? null,
          sha256: latest.sha256 ?? null,
          documentIntent: latest.documentIntent ?? null,
          indexed: (latest.clauseCount ?? 0) > 0,
          clauseCount: latest.clauseCount ?? null,
          clauseCoverage: latest.clauseCoverage ?? null,
        }
      : null,
    createdAt: contract.createdAt,
    updatedAt: contract.updatedAt,
    asOf,
  };

  if (include.has('digest'))
    body.digest = contract.digest
      ? {
          kind: 'model_generated',
          text: contract.digest,
          citations: '[§path] marks cite clause paths of the latest version',
        }
      : null;
  if (include.has('proposals'))
    body.proposals = {
      items: (proposals.extractionProposals?.edges ?? []).map(({ node }) => ({
        id: node.id,
        field: node.contractField,
        proposedValue: node.proposedValue,
        currentValue: node.currentValue ?? null,
        verification: node.verification ?? null,
        modelSelfAssessment: node.confidence ?? null,
        quote: node.quote ?? null,
        clause: node.documentClause
          ? {
              id: node.documentClause.id,
              path: node.documentClause.clausePath,
              heading: node.documentClause.heading,
            }
          : null,
        versionNumber: node.documentVersion?.versionNumber ?? null,
      })),
      total: proposals.extractionProposals?.totalCount ?? null,
      complete: !proposals.extractionProposals?.pageInfo?.hasNextPage,
    };
  if (include.has('obligations')) {
    const row = (o: (typeof obligationRows)[number]) => ({
      id: o.id,
      name: o.name,
      kind: o.kind ?? null,
      status: o.status ?? null,
      dueDate: o.dueDate ?? null,
      recurrence: o.recurrence ?? null,
      obligor: o.obligor || null,
      obligee: o.obligee || null,
      source: o.source ?? null,
      modelSelfAssessment: o.confidence ?? null,
      clause: o.documentClause
        ? {
            id: o.documentClause.id,
            path: o.documentClause.clausePath,
            heading: o.documentClause.heading,
          }
        : null,
    });
    body.obligations = {
      accepted: accepted.map(row),
      proposed: obligationRows.filter((o) => o.proposed === true).map(row),
      total: obligations.obligations?.totalCount ?? null,
      complete: !obligations.obligations?.pageInfo?.hasNextPage,
    };
  }
  if (include.has('approvals'))
    body.approvals = approvalRows.map((a) => ({
      id: a.id,
      step: a.step ?? null,
      decision: a.decision ?? null,
      decidedAt: a.decidedAt ?? null,
      approver: a.approver
        ? { id: a.approver.id, name: person(a.approver) }
        : null,
      version: a.documentVersion
        ? {
            id: a.documentVersion.id,
            versionNumber: a.documentVersion.versionNumber ?? null,
            sha256: a.documentVersion.sha256 ?? null,
          }
        : null,
    }));
  if (include.has('versions'))
    body.versions = {
      items: versions.map((v) => ({
        id: v.id,
        name: v.name,
        versionNumber: v.versionNumber ?? null,
        source: v.source ?? null,
        authoringSurface: v.authoringSurface ?? null,
        documentIntent: v.documentIntent ?? null,
        sha256: v.sha256 ?? null,
        indexed: (v.clauseCount ?? 0) > 0,
        clauseCount: v.clauseCount ?? null,
        clauseCoverage: v.clauseCoverage ?? null,
        isLocked: v.isLocked === true,
        createdAt: v.createdAt,
      })),
      complete: !contract.documentVersions?.pageInfo?.hasNextPage,
    };
  if (include.has('deadlines'))
    body.deadlines = renewalWindow(
      [
        {
          id: contract.id,
          name: contract.name ?? '',
          status: contract.status ?? null,
          endDate: contract.endDate ?? null,
          noticePeriodDays: contract.noticePeriodDays ?? null,
          autoRenew: contract.autoRenew === true,
          counterparty: contract.counterparty
            ? {
                id: contract.counterparty.id,
                name: contract.counterparty.name ?? '',
              }
            : null,
        },
      ],
      asOf,
      3650,
      ['notice', 'expiry'],
      { [contract.id]: contract.effectiveDate },
    );
  if (include.has('actions'))
    body.actions = WRITE_ACTIONS.map((a) => ({
      ...a,
      availability: 'unavailable',
      whyUnavailable:
        'Writes are not enabled on this surface; use the Twenty UI',
    }));

  return body;
};

export default defineLogicFunction({
  universalIdentifier: 'ee2472a7-f8b4-43ff-8d5e-699b6c710763',
  name: 'contracts-get',
  description:
    'get_contract: one contract with its lifecycle, phase and health (and the reasons), counts, latest version with its hash and index state, and optional sections: digest, proposals, obligations (accepted and proposed apart), approvals, versions, deadlines, actions.',
  timeoutSeconds: 30,
  handler,
  httpRouteTriggerSettings: {
    path: '/contracts/get',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
