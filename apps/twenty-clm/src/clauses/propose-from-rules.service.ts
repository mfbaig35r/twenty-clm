import { type CoreApiClient } from 'twenty-client-sdk/core';

import { ruleProposals } from 'src/clauses/rule-proposals.util';
import { suggestStatus } from 'src/clauses/suggest-status.util';
import {
  parseOurEntities,
  sameValue,
  verifyAgainstFacts,
} from 'src/clauses/verify-proposal.util';
import { FIELD_LABEL, isExtractableField } from 'src/extraction/types';
import { type RuleProposal } from 'src/types/rule-proposal';
import { notFoundAs } from 'src/utils/not-found-as.util';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';

/**
 * Proposals from the rules alone, for a version's contract: with `fields: 'all'`, the effective date, governing law
 * and counterparty the clauses state (for a contract read without a model), and in every case a status suggestion
 * from end date, signature and draft markings. Only for empty fields, never a value already open, always as
 * proposals (provider "rules") that a person accepts. Returns how many were written.
 */
export const proposeFromRules = async (
  client: CoreApiClient,
  documentVersionId: string,
  options: {
    fields: 'all' | 'status';
    env?: Record<string, string | undefined>;
    today?: string;
  },
): Promise<number> => {
  const env = options.env ?? process.env;
  const today = options.today ?? new Date().toISOString().slice(0, 10);
  const { documentVersion: version } = await client
    .query({
      documentVersion: {
        __args: { filter: { id: { eq: documentVersionId } } },
        id: true,
        contractId: true,
        source: true,
        versionNumber: true,
        extractedText: true,
        contract: {
          id: true,
          status: true,
          effectiveDate: true,
          endDate: true,
          governingLaw: true,
          counterpartyId: true,
        },
      },
    })
    .catch((error) => notFoundAs(error, { documentVersion: null }));
  const contract = version?.contract;
  if (!version || !contract) return 0;
  // The contract's latest version speaks for it: an earlier draft of a merged contract proposes nothing.
  const { documentVersions: newer } = await client.query({
    documentVersions: {
      __args: {
        filter: {
          contractId: { eq: contract.id },
          versionNumber: { gt: version.versionNumber ?? 0 },
        },
        first: 1,
      },
      edges: { node: { id: true } },
    },
  });
  if ((newer?.edges ?? []).length > 0) return 0;

  const open = (
    await pageAll((after) =>
      client
        .query({
          extractionProposals: {
            __args: {
              filter: {
                contractId: { eq: contract.id },
                status: { eq: 'PROPOSED' },
              },
              first: PAGE,
              after,
            },
            edges: { node: { contractField: true, proposedValue: true } },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.extractionProposals),
    )
  ).map((e) => e.node);
  const clauses = (
    await pageAll((after) =>
      client
        .query({
          documentClauses: {
            __args: {
              filter: { documentVersionId: { eq: documentVersionId } },
              first: PAGE,
              after,
            },
            edges: { node: { id: true, ordinal: true, text: true } },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.documentClauses),
    )
  ).map((e) => ({
    id: e.node.id,
    ordinal: e.node.ordinal ?? 0,
    text: e.node.text ?? '',
  }));
  const facts = (
    await pageAll((after) =>
      client
        .query({
          documentEntities: {
            __args: {
              filter: { documentVersionId: { eq: documentVersionId } },
              first: PAGE,
              after,
            },
            edges: {
              node: {
                documentClauseId: true,
                entityType: true,
                value: true,
                normalizedValue: true,
                entityRole: true,
                otherNames: true,
              },
            },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.documentEntities),
    )
  ).map(({ node }) => ({
    documentClauseId: node.documentClauseId ?? null,
    entityType: node.entityType ?? '',
    value: node.value ?? '',
    normalizedValue: node.normalizedValue ?? '',
    entityRole: node.entityRole ?? null,
    otherNames: (node.otherNames ?? []).filter((a) => typeof a === 'string'),
  }));

  const filled = new Set<string>(
    [
      contract.effectiveDate ? 'effectiveDate' : '',
      contract.governingLaw ? 'governingLaw' : '',
      contract.counterpartyId ? 'counterpartyName' : '',
    ].filter(Boolean),
  );
  const proposals: RuleProposal[] =
    options.fields === 'all'
      ? ruleProposals({
          clauses,
          facts,
          ourEntities: parseOurEntities(env.OUR_ENTITIES),
          filled,
        })
      : [];
  if (!contract.status) {
    const pendingEnd =
      open.find((p) => p.contractField === 'endDate')?.proposedValue ?? null;
    const status = suggestStatus({
      text: version.extractedText ?? '',
      signedVersion: version.source === 'SIGNED',
      endDate: contract.endDate ?? pendingEnd,
      today,
    });
    if (status) proposals.push(status);
  }

  let written = 0;
  for (const p of proposals) {
    if (
      open.some(
        (o) =>
          o.contractField === p.field &&
          sameValue(o.proposedValue ?? '', p.value),
      )
    )
      continue;
    const clause = p.clauseId
      ? clauses.find((c) => c.id === p.clauseId)
      : undefined;
    const verification =
      clause && isExtractableField(p.field)
        ? verifyAgainstFacts(
            p.field,
            p.value,
            facts.filter((f) => f.documentClauseId === clause.id),
            clause.text,
          )
        : 'NOT_CHECKED';
    await client.mutation({
      createExtractionProposal: {
        __args: {
          data: {
            name: `${FIELD_LABEL[p.field]}: ${p.value}`,
            contractField: p.field,
            proposedValue: p.value,
            currentValue: '',
            confidence: p.confidence,
            quote: p.quote.slice(0, 1000),
            status: 'PROPOSED',
            provider: 'rules',
            model: '',
            verification,
            autoAccepted: false,
            contractId: contract.id,
            documentVersionId,
            documentClauseId: p.clauseId ?? undefined,
          },
        },
        id: true,
      },
    });
    written += 1;
  }
  return written;
};
