import { CoreApiClient } from 'twenty-client-sdk/core';

import { locateQuote } from 'src/clauses/clauses-for-extraction.util';
import { classifyClause } from 'src/clauses/classify-clause.util';
import { type ClauseType } from 'src/clauses/clause-types';
import { extractEntities } from 'src/clauses/extract-entities.util';
import {
  pickCitedClause,
  verifyAgainstFacts,
} from 'src/clauses/verify-proposal.util';
import { isExtractableField } from 'src/extraction/types';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';

export type RefreshResult = {
  documentVersionId: string;
  clauses: number;
  factsBefore: number;
  factsAfter: number;
  reverified: number;
  nowVerified: number;
  retyped: number;
};

const BATCH = 60;

/**
 * Re-reads the rule-based facts of a version from its stored clauses, without re-cutting and without a model:
 * for when the rules improve. Model-resolved parties are kept. Open proposals on the version are re-checked
 * against the new facts, so a value that could not be verified yesterday can be today.
 */
export const refreshVersionFacts = async (
  documentVersionId: string,
): Promise<RefreshResult | null> => {
  const client = new CoreApiClient({ runAs: 'application' });
  const { documentVersion } = await client
    .query({
      documentVersion: {
        __args: { filter: { id: { eq: documentVersionId } } },
        id: true,
        contractId: true,
      },
    })
    .catch(() => ({ documentVersion: null }));
  if (!documentVersion?.contractId) return null;
  const documentClauses = {
    edges: await pageAll((after) =>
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
                clausePath: true,
                clauseType: true,
                typeSource: true,
                heading: true,
                text: true,
              },
            },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.documentClauses),
    ),
  };
  const clauses = (documentClauses?.edges ?? []).map((e) => e.node);
  if (clauses.length === 0) return null;

  // Rules improve; re-type what the rules typed. A type the model set stays.
  const retypes = new Map<ClauseType, string[]>();
  for (const c of clauses) {
    if (c.typeSource === 'MODEL') continue;
    const next = classifyClause(c.heading || null, c.text ?? '');
    if (next !== c.clauseType) {
      retypes.set(next, [...(retypes.get(next) ?? []), c.id]);
      c.clauseType = next;
    }
  }
  // One write per new type, not per clause: the app shares a 500-requests-a-minute budget.
  for (const [clauseType, ids] of retypes)
    await client.mutation({
      updateDocumentClauses: {
        __args: { filter: { id: { in: ids } }, data: { clauseType } },
        id: true,
      },
    });
  const retyped = [...retypes.values()].reduce((n, ids) => n + ids.length, 0);

  // Out with the old rule facts, in batches; model parties stay.
  let factsBefore = 0;
  for (;;) {
    const page = {
      documentEntities: {
        edges: await pageAll((after) =>
          client
            .query({
              documentEntities: {
                __args: {
                  filter: {
                    documentVersionId: { eq: documentVersionId },
                    source: { eq: 'RULES' },
                  },
                  first: PAGE,
                  after,
                },
                edges: { node: { id: true } },
                pageInfo: PAGE_INFO,
              },
            })
            .then((r) => r.documentEntities),
        ),
      },
    };
    const ids = (page.documentEntities?.edges ?? []).map((e) => e.node.id);
    if (ids.length === 0) break;
    factsBefore += ids.length;
    await client.mutation({
      deleteDocumentEntities: {
        __args: { filter: { id: { in: ids } } },
        id: true,
      },
    });
  }
  const { documentEntities: modelParties } = await client.query({
    documentEntities: {
      __args: {
        filter: {
          documentVersionId: { eq: documentVersionId },
          entityType: { eq: 'PARTY' },
        },
        first: 50,
      },
      edges: { node: { id: true } },
    },
  });
  const hasModelParties = (modelParties?.edges ?? []).length > 0;

  const rows = clauses.flatMap((c) =>
    extractEntities(c.text ?? '', {
      preamble:
        c.ordinal === 0 ||
        c.clauseType === 'PARTIES' ||
        (c.clausePath ?? '').startsWith('0'),
    })
      .filter((e) => !(hasModelParties && e.entityType === 'PARTY'))
      .map((e) => ({
        name:
          e.entityType === 'PARTY' && e.role
            ? `${e.value} (${e.role})`
            : e.entityType === 'DEFINED_TERM'
              ? `"${e.value}"`
              : e.value,
        entityType: e.entityType,
        value: e.value,
        normalizedValue: e.normalizedValue,
        entityRole: e.role ?? '',
        charStart: e.charStart,
        charEnd: e.charEnd,
        confidence: e.confidence,
        source: 'RULES' as const,
        documentClauseId: c.id,
        documentVersionId,
        contractId: documentVersion.contractId!,
      })),
  );
  for (let i = 0; i < rows.length; i += BATCH)
    await client.mutation({
      createDocumentEntities: {
        __args: { data: rows.slice(i, i + BATCH) },
        id: true,
      },
    });

  // Re-check the open proposals of this version against what the rules now read.
  const factsByClause = new Map<
    string,
    { entityType: string; value: string; normalizedValue: string }[]
  >();
  for (const r of rows)
    factsByClause.set(r.documentClauseId, [
      ...(factsByClause.get(r.documentClauseId) ?? []),
      r,
    ]);
  const byPath = new Map<string, typeof clauses>();
  for (const c of clauses)
    byPath.set(c.clausePath ?? '', [
      ...(byPath.get(c.clausePath ?? '') ?? []),
      c,
    ]);
  const extractionProposals = {
    edges: await pageAll((after) =>
      client
        .query({
          extractionProposals: {
            __args: {
              filter: {
                documentVersionId: { eq: documentVersionId },
                status: { eq: 'PROPOSED' },
              },
              first: PAGE,
              after,
            },
            edges: {
              node: {
                id: true,
                contractField: true,
                proposedValue: true,
                quote: true,
                verification: true,
                documentClauseId: true,
                documentClause: { clausePath: true },
              },
            },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.extractionProposals),
    ),
  };
  let reverified = 0,
    nowVerified = 0;
  for (const { node: p } of extractionProposals?.edges ?? []) {
    const field = p.contractField ?? '';
    if (!isExtractableField(field)) continue;
    // A proposal that lost its clause (a re-cut, or a citation that did not parse at the time) is re-anchored by its quote.
    let candidates = (
      p.documentClauseId
        ? clauses.filter((c) => c.id === p.documentClauseId)
        : (byPath.get(p.documentClause?.clausePath ?? '') ?? [])
    ).map((c) => ({
      ...c,
      text: c.text ?? '',
      factCount: (factsByClause.get(c.id) ?? []).length,
    }));
    if (candidates.length === 0 && p.quote) {
      const located = locateQuote(
        clauses.map((c) => ({
          id: c.id,
          clausePath: c.clausePath ?? '',
          clauseType: c.clauseType ?? 'OTHER',
          ordinal: c.ordinal ?? 0,
          text: c.text ?? '',
        })),
        p.quote,
      );
      const found = located ? clauses.find((c) => c.id === located) : undefined;
      if (found)
        candidates = [
          {
            ...found,
            text: found.text ?? '',
            factCount: (factsByClause.get(found.id) ?? []).length,
          },
        ];
    }
    const clause = pickCitedClause(candidates, p.quote ?? '');
    if (!clause) continue;
    const verification = verifyAgainstFacts(
      field,
      p.proposedValue ?? '',
      factsByClause.get(clause.id) ?? [],
      clause.text,
    );
    const relink = p.documentClauseId !== clause.id;
    if (verification !== p.verification || relink) {
      await client.mutation({
        updateExtractionProposal: {
          __args: {
            id: p.id,
            data: {
              verification,
              ...(relink ? { documentClauseId: clause.id } : {}),
            },
          },
          id: true,
        },
      });
      reverified += 1;
    }
    if (verification === 'VERIFIED') nowVerified += 1;
  }
  return {
    documentVersionId,
    clauses: clauses.length,
    factsBefore,
    factsAfter: rows.length,
    reverified,
    nowVerified,
    retyped,
  };
};
