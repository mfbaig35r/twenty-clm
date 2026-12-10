import { CoreApiClient } from 'twenty-client-sdk/core';

import { loadVersionClauses } from 'src/clauses/load-version-clauses.util';
import { loadVersionForPass } from 'src/clauses/load-version-for-pass.util';
import {
  type ObligationParty,
  proposeObligationsWithModel,
  wordOverlap,
} from 'src/clauses/propose-obligations-with-model.util';
import { recordModelCall, withModelLog } from 'src/model/model-call-log.util';
import { selectComplete } from 'src/model/select-model';
import { OBLIGATIONS_PROMPT } from 'src/prompts/obligations.prompt';
import { type ClauseRow } from 'src/types/clause-row';
import { type ModelPassResult } from 'src/types/model-pass-result';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';

export type ProposeObligationsResult = ModelPassResult<{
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
}>;

const MAX_PER_VERSION = 40;

/** Reads a version's obligations with the model and writes them as proposed Obligation records, one per clause and duty, never twice. */
export const proposeVersionObligations = async (
  documentVersionId: string,
  chosen = selectComplete(),
  client: CoreApiClient = new CoreApiClient({ runAs: 'application' }),
): Promise<ProposeObligationsResult> => {
  if (!chosen) return { status: 'off' };
  const version = await loadVersionForPass(client, documentVersionId);
  if (!version) return { status: 'not-found' };
  // Obligations belong to the contract, read from its latest document; an older version would propose the same duties twice.
  const { documentVersions: newer } = await client.query({
    documentVersions: {
      __args: {
        filter: {
          contractId: { eq: version.contractId },
          versionNumber: { gt: version.versionNumber ?? 0 },
        },
        first: 1,
      },
      edges: { node: { id: true } },
    },
  });
  if ((newer?.edges ?? []).length > 0) return { status: 'not-latest' };
  const [rows, { documentEntities }, existing] = await Promise.all([
    loadVersionClauses(client, documentVersionId),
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
              filter: { contractId: { eq: version.contractId } },
              first: PAGE,
              after,
            },
            edges: { node: { name: true, documentClauseId: true } },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.obligations),
    ),
  ]);
  if (rows.length === 0) return { status: 'no-clauses' };
  const parties: ObligationParty[] = (documentEntities?.edges ?? []).map(
    (e) => ({
      name: e.node.normalizedValue || e.node.value || '',
      role: e.node.entityRole ?? '',
    }),
  );
  const logged = withModelLog(
    chosen,
    OBLIGATIONS_PROMPT,
    {
      contractId: version.contractId,
      documentVersionId,
    },
    (record, context) => recordModelCall(record, context, client),
  );
  const proposed = (
    await proposeObligationsWithModel(parties, rows, logged.complete)
  ).slice(0, MAX_PER_VERSION);
  const byPath = new Map<string, ClauseRow[]>();
  for (const c of rows)
    byPath.set(c.clausePath, [...(byPath.get(c.clausePath) ?? []), c]);
  const have = new Set(
    existing.map(
      (e) =>
        `${e.node.documentClauseId ?? ''}|${(e.node.name ?? '').toLowerCase()}`,
    ),
  );
  const existingNames = existing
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
        c.text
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
            contractId: version.contractId,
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
    await recordDocumentEvent(
      {
        eventType: 'EXTRACTION_PROPOSED',
        name: `${items.length} obligation${items.length === 1 ? '' : 's'} proposed from ${version.name ?? 'a version'}`,
        actor: 'Twenty CLM',
        contractId: version.contractId,
        documentVersionId,
        detail: {
          provider: 'obligations',
          model: chosen.model,
          proposed: items.map((i) => i.what),
          duplicates,
        },
      },
      client,
    );
  return {
    status: 'done',
    documentVersionId,
    proposed: items.length,
    duplicates,
    model: chosen.model,
    items,
  };
};
