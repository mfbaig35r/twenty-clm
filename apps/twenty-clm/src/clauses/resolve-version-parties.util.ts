import { CoreApiClient } from 'twenty-client-sdk/core';

import {
  openingText,
  resolvePartiesWithModel,
} from 'src/clauses/resolve-parties-with-model.util';
import { withModelLog } from 'src/clauses/model-call-log.util';
import { selectComplete } from 'src/clauses/type-version-clauses.util';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';
import { notFoundAs } from 'src/utils/not-found-as.util';

export type ResolvePartiesResult =
  | { status: 'off' }
  | { status: 'not-found' }
  | {
      status: 'done';
      documentVersionId: string;
      parties: { name: string; role: string; aliases: string[] }[];
      replaced: number;
      model: string;
    };

/**
 * Asks the model who the parties are and writes them as PARTY entities on the version's opening clause,
 * replacing the rule-based parties when the model found at least one signatory. Third parties are not written.
 */
export const resolveVersionParties = async (
  documentVersionId: string,
  chosen = selectComplete(),
): Promise<ResolvePartiesResult> => {
  if (!chosen) return { status: 'off' };
  const client = new CoreApiClient({ runAs: 'application' });
  const { documentVersion } = await client
    .query({
      documentVersion: {
        __args: { filter: { id: { eq: documentVersionId } } },
        id: true,
        contractId: true,
      },
    })
    .catch((error) => notFoundAs(error, { documentVersion: null }));
  if (!documentVersion?.contractId) return { status: 'not-found' };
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
                text: true,
              },
            },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.documentClauses),
    ),
  };
  const clauses = (documentClauses?.edges ?? []).map((e) => ({
    id: e.node.id,
    ordinal: e.node.ordinal ?? 0,
    clausePath: e.node.clausePath ?? '',
    clauseType: e.node.clauseType ?? 'OTHER',
    text: e.node.text ?? '',
  }));
  if (clauses.length === 0)
    return {
      status: 'done',
      documentVersionId,
      parties: [],
      replaced: 0,
      model: chosen.model,
    };
  const opening = openingText(clauses);
  const logged = withModelLog(chosen, {
    purpose: 'parties',
    contractId: documentVersion.contractId,
    documentVersionId,
  });
  const parties = (
    await resolvePartiesWithModel(opening, logged.complete)
  ).filter((p) => p.isCounterparty);
  if (parties.length === 0)
    return {
      status: 'done',
      documentVersionId,
      parties: [],
      replaced: 0,
      model: chosen.model,
    };

  // The clause the opening came from carries the entities; offsets point at the name when it appears there.
  const anchor =
    clauses.find(
      (c) => c.clausePath === '0' || c.clausePath.startsWith('0.'),
    ) ?? clauses[0];
  const existing = {
    documentEntities: {
      edges: await pageAll((after) =>
        client
          .query({
            documentEntities: {
              __args: {
                filter: {
                  documentVersionId: { eq: documentVersionId },
                  entityType: { eq: 'PARTY' },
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
  const oldIds = (existing.documentEntities?.edges ?? []).map((e) => e.node.id);
  await client.mutation({
    createDocumentEntities: {
      __args: {
        data: parties.map((p) => {
          const needle =
            [p.canonicalName, ...p.surfaceForms]
              .map((s) => anchor.text.indexOf(s))
              .find((i) => i >= 0) ?? -1;
          const found =
            needle >= 0
              ? [p.canonicalName, ...p.surfaceForms].find(
                  (s) => anchor.text.indexOf(s) === needle,
                )!
              : '';
          return {
            name: p.role ? `${p.canonicalName} (${p.role})` : p.canonicalName,
            entityType: 'PARTY' as const,
            value: found || p.canonicalName,
            normalizedValue: p.canonicalName,
            aliases: p.surfaceForms
              .filter((s) => s !== p.canonicalName)
              .join(' | '),
            entityRole: p.role,
            charStart: needle >= 0 ? needle : 0,
            charEnd: needle >= 0 ? needle + found.length : 0,
            confidence: 0.85,
            source: 'MODEL' as const,
            documentClauseId: anchor.id,
            documentVersionId,
            contractId: documentVersion.contractId!,
          };
        }),
      },
      id: true,
    },
  });
  // The old parties go only once the new ones are written; a failure in between leaves the version with parties.
  if (oldIds.length > 0)
    await client.mutation({
      deleteDocumentEntities: {
        __args: { filter: { id: { in: oldIds } } },
        id: true,
      },
    });
  return {
    status: 'done',
    documentVersionId,
    parties: parties.map((p) => ({
      name: p.canonicalName,
      role: p.role,
      aliases: p.surfaceForms,
    })),
    replaced: oldIds.length,
    model: chosen.model,
  };
};
