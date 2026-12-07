import { CoreApiClient } from 'twenty-client-sdk/core';

import {
  type ObligationClause,
  type ObligationParty,
  proposeObligationsWithModel,
  wordOverlap,
} from 'src/clauses/propose-obligations-with-model.util';
import { withModelLog } from 'src/clauses/model-call-log.util';
import { selectComplete } from 'src/clauses/type-version-clauses.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';
import { notFoundAs } from 'src/utils/not-found-as.util';

export type ProposeObligationsResult =
  | { status: 'off' }
  | { status: 'not-found' }
  | { status: 'no-clauses' }
  | { status: 'not-latest' }
  | {
      status: 'done';
      documentVersionId: string;
      proposed: number;
      duplicates: number;
      model: string;
      items: {
        what: string;
        kind: string;
        obligor: string;
        clausePath: string;
      }[];
    };

const MAX_PER_VERSION = 40;

/** Reads a version's obligations with the model and writes them as proposed Obligation records, one per clause and duty, never twice. */
export const proposeVersionObligations = async (
  documentVersionId: string,
  chosen = selectComplete(),
): Promise<ProposeObligationsResult> => {
  if (!chosen) return { status: 'off' };
  const client = new CoreApiClient({ runAs: 'application' });
  const { documentVersion } = await client
    .query({
      documentVersion: {
        __args: { filter: { id: { eq: documentVersionId } } },
        id: true,
        name: true,
        contractId: true,
        versionNumber: true,
      },
    })
    .catch((error) => notFoundAs(error, { documentVersion: null }));
  if (!documentVersion?.contractId) return { status: 'not-found' };
  // Obligations belong to the contract, read from its latest document; an older version would propose the same duties twice.
  const { documentVersions: newer } = await client.query({
    documentVersions: {
      __args: {
        filter: {
          contractId: { eq: documentVersion.contractId },
          versionNumber: { gt: documentVersion.versionNumber ?? 0 },
        },
        first: 1,
      },
      edges: { node: { id: true } },
    },
  });
  if ((newer?.edges ?? []).length > 0) return { status: 'not-latest' };
  const [{ documentClauses }, { documentEntities }, { obligations: existing }] =
    await Promise.all([
      pageAll((after) =>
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
                  clausePath: true,
                  heading: true,
                  subject: true,
                  summary: true,
                  text: true,
                  clauseType: true,
                },
              },
              pageInfo: PAGE_INFO,
            },
          })
          .then((r) => r.documentClauses),
      ).then((edges) => ({ documentClauses: { edges } })),
      client.query({
        documentEntities: {
          __args: {
            filter: {
              documentVersionId: { eq: documentVersionId },
              entityType: { eq: 'PARTY' },
            },
            first: 20,
          },
          edges: {
            node: { normalizedValue: true, value: true, entityRole: true },
          },
        },
      }),
      pageAll((after) =>
        client
          .query({
            obligations: {
              __args: {
                filter: { contractId: { eq: documentVersion.contractId } },
                first: PAGE,
                after,
              },
              edges: { node: { name: true, documentClauseId: true } },
              pageInfo: PAGE_INFO,
            },
          })
          .then((r) => r.obligations),
      ).then((edges) => ({ obligations: { edges } })),
    ]);
  const rows = (documentClauses?.edges ?? []).map((e) => e.node);
  if (rows.length === 0) return { status: 'no-clauses' };
  const parties: ObligationParty[] = (documentEntities?.edges ?? []).map(
    (e) => ({
      name: e.node.normalizedValue || e.node.value || '',
      role: e.node.entityRole ?? '',
    }),
  );
  const clauses: ObligationClause[] = rows.map((c) => ({
    clausePath: c.clausePath ?? '',
    heading: c.heading || null,
    subject: c.subject || null,
    summary: c.summary || null,
    text: c.text ?? '',
    clauseType: c.clauseType ?? 'OTHER',
  }));
  const logged = withModelLog(chosen, {
    purpose: 'obligations',
    contractId: documentVersion.contractId,
    documentVersionId,
  });
  const proposed = (
    await proposeObligationsWithModel(parties, clauses, logged.complete)
  ).slice(0, MAX_PER_VERSION);
  const byPath = new Map<string, typeof rows>();
  for (const c of rows)
    byPath.set(c.clausePath ?? '', [
      ...(byPath.get(c.clausePath ?? '') ?? []),
      c,
    ]);
  const have = new Set(
    (existing?.edges ?? []).map(
      (e) =>
        `${e.node.documentClauseId ?? ''}|${(e.node.name ?? '').toLowerCase()}`,
    ),
  );
  const existingNames = (existing?.edges ?? [])
    .map((e) => e.node.name ?? '')
    .filter((n) => n.length > 0);
  let duplicates = 0;
  const items: {
    what: string;
    kind: string;
    obligor: string;
    clausePath: string;
  }[] = [];
  for (const o of proposed) {
    const candidates = byPath.get(o.clausePath) ?? [];
    const clause =
      candidates.find((c) =>
        (c.text ?? '')
          .toLowerCase()
          .includes(o.what.toLowerCase().split(' ').slice(0, 3).join(' ')),
      ) ?? candidates[0];
    if (!clause) continue;
    if (
      have.has(`${clause.id}|${o.what.toLowerCase()}`) ||
      existingNames.some(
        (n) => wordOverlap(n, o.what) >= 0.6 && o.what.length > 12,
      )
    ) {
      duplicates += 1;
      continue;
    }
    have.add(`${clause.id}|${o.what.toLowerCase()}`);
    await client.mutation({
      createObligation: {
        __args: {
          data: {
            name: o.what,
            kind: o.kind,
            status: 'OPEN',
            proposed: true,
            source: 'MODEL',
            obligor: o.obligor,
            obligee: o.obligee,
            trigger: o.trigger,
            recurrence: o.recurrence,
            confidence: o.confidence,
            dueDate: o.dueDate,
            description: `${o.obligor || 'A party'} must ${o.what.charAt(0).toLowerCase()}${o.what.slice(1)}${o.obligee ? ` for ${o.obligee}` : ''}${o.trigger ? `, ${o.trigger}` : ''}${o.reciprocal ? ' (mutual)' : ''}. Read from clause §${o.clausePath}${clause.heading ? ` ${clause.heading.replace(/\s+/g, ' ')}` : ''}.`,
            contractId: documentVersion.contractId,
            documentClauseId: clause.id,
          },
        },
        id: true,
      },
    });
    items.push({
      what: o.what,
      kind: o.kind,
      obligor: o.obligor,
      clausePath: o.clausePath,
    });
  }
  if (items.length > 0)
    await recordDocumentEvent({
      eventType: 'EXTRACTION_PROPOSED',
      name: `${items.length} obligation${items.length === 1 ? '' : 's'} proposed from ${documentVersion.name ?? 'a version'}`,
      actor: 'Twenty CLM',
      contractId: documentVersion.contractId,
      documentVersionId,
      detail: {
        provider: 'obligations',
        model: chosen.model,
        proposed: items.map((i) => i.what),
        duplicates,
      },
    });
  return {
    status: 'done',
    documentVersionId,
    proposed: items.length,
    duplicates,
    model: chosen.model,
    items,
  };
};
