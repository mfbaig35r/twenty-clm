import { CoreApiClient } from 'twenty-client-sdk/core';

import { loadVersionClauses } from 'src/clauses/load-version-clauses.util';
import { loadVersionForPass } from 'src/clauses/load-version-for-pass.util';
import {
  openingText,
  resolvePartiesWithModel,
} from 'src/clauses/resolve-parties-with-model.util';
import { recordModelCall, withModelLog } from 'src/model/model-call-log.util';
import { selectComplete } from 'src/model/select-model';
import { PARTIES_PROMPT } from 'src/prompts/parties.prompt';
import { type ModelPassResult } from 'src/types/model-pass-result';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';

export type ResolvePartiesResult = ModelPassResult<{
  documentVersionId: string;
  parties: { name: string; role: string; aliases: string[] }[];
  replaced: number;
  model: string;
}>;

/** Where a party's name first appears in the anchor clause, so the entity's offsets point at it. */
const locateName = (
  text: string,
  names: string[],
): { start: number; found: string } | null => {
  for (const name of names) {
    const start = text.indexOf(name);
    if (start >= 0) return { start, found: name };
  }
  return null;
};

/**
 * Asks the model who the parties are and writes them as PARTY entities on the version's opening clause,
 * replacing the rule-based parties when the model found at least one signatory. Third parties are not written.
 */
export const resolveVersionParties = async (
  documentVersionId: string,
  chosen = selectComplete(),
  client: CoreApiClient = new CoreApiClient({ runAs: 'application' }),
): Promise<ResolvePartiesResult> => {
  if (!chosen) return { status: 'off' };
  const version = await loadVersionForPass(client, documentVersionId);
  if (!version) return { status: 'not-found' };
  const clauses = await loadVersionClauses(client, documentVersionId);
  const none = {
    status: 'done' as const,
    documentVersionId,
    parties: [],
    replaced: 0,
    model: chosen.model,
  };
  if (clauses.length === 0) return none;
  const opening = openingText(clauses);
  const logged = withModelLog(
    chosen,
    PARTIES_PROMPT,
    {
      contractId: version.contractId,
      documentVersionId,
    },
    (record, context) => recordModelCall(record, context, client),
  );
  const parties = (
    await resolvePartiesWithModel(opening, logged.complete)
  ).filter((p) => p.isCounterparty);
  if (parties.length === 0) return none;

  // The clause the opening came from carries the entities; offsets point at the name when it appears there.
  const anchor =
    clauses.find(
      (c) => c.clausePath === '0' || c.clausePath.startsWith('0.'),
    ) ?? clauses[0];
  const oldIds = (
    await pageAll((after) =>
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
    )
  ).map((e) => e.node.id);
  await client.mutation({
    createDocumentEntities: {
      __args: {
        data: parties.map((p) => {
          const located = locateName(anchor.text, [
            p.canonicalName,
            ...p.surfaceForms,
          ]);
          return {
            name: p.role ? `${p.canonicalName} (${p.role})` : p.canonicalName,
            entityType: 'PARTY' as const,
            value: located?.found ?? p.canonicalName,
            normalizedValue: p.canonicalName,
            aliases: p.surfaceForms
              .filter((s) => s !== p.canonicalName)
              .join(' | '),
            entityRole: p.role,
            charStart: located?.start ?? 0,
            charEnd: located ? located.start + located.found.length : 0,
            confidence: 0.85,
            source: 'MODEL' as const,
            documentClauseId: anchor.id,
            documentVersionId,
            contractId: version.contractId,
            matterId: version.matterId ?? undefined,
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
