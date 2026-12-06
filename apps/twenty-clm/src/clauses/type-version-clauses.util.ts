import { CoreApiClient } from 'twenty-client-sdk/core';

import { anthropicComplete, typeClausesWithModel, type Complete } from 'src/clauses/type-clauses-with-model.util';

export type TypeVersionResult =
  | { status: 'off' }
  | { status: 'not-found' }
  | { status: 'done'; documentVersionId: string; candidates: number; typed: number; model: string };

/** The model to use, or null when the workspace has not turned one on. Mirrors the extraction switch. */
export const selectComplete = (env: Record<string, string | undefined> = process.env): { complete: Complete; model: string } | null => {
  if ((env.AI_PROVIDER ?? 'off').trim().toLowerCase() !== 'anthropic') return null;
  const key = env.AI_API_KEY?.trim();
  if (!key) return null;
  const model = env.AI_MODEL?.trim() || 'claude-sonnet-5';
  return { complete: anthropicComplete(key, model), model };
};

/** Types one version's Other clauses with the model and writes the labels back with MODEL as the source. */
export const typeVersionClausesWithModel = async (documentVersionId: string, chosen = selectComplete()): Promise<TypeVersionResult> => {
  if (!chosen) return { status: 'off' };
  const client = new CoreApiClient({ runAs: 'application' });
  const { documentVersion } = await client.query({ documentVersion: { __args: { filter: { id: { eq: documentVersionId } } }, id: true } }).catch(() => ({ documentVersion: null }));
  if (!documentVersion) return { status: 'not-found' };
  const { documentClauses } = await client.query({
    documentClauses: { __args: { filter: { documentVersionId: { eq: documentVersionId }, clauseType: { eq: 'OTHER' }, typeSource: { eq: 'RULES' } }, orderBy: [{ ordinal: 'AscNullsLast' }], first: 1000 }, edges: { node: { id: true, clausePath: true, heading: true, text: true } } },
  });
  const candidates = (documentClauses?.edges ?? []).map((e) => ({ id: e.node.id, clausePath: e.node.clausePath ?? '', heading: e.node.heading || null, text: e.node.text ?? '' }));
  if (candidates.length === 0) return { status: 'done', documentVersionId, candidates: 0, typed: 0, model: chosen.model };
  const typings = await typeClausesWithModel(candidates, chosen.complete);
  for (const t of typings) {
    await client.mutation({ updateDocumentClause: { __args: { id: t.id, data: { clauseType: t.clauseType, typeSource: 'MODEL' } }, id: true } });
  }
  return { status: 'done', documentVersionId, candidates: candidates.length, typed: typings.length, model: chosen.model };
};
