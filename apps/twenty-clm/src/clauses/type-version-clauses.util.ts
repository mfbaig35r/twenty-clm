import { CoreApiClient } from 'twenty-client-sdk/core';

import {
  type ChosenModel,
  usageBox,
  withModelLog,
} from 'src/clauses/model-call-log.util';
import {
  anthropicComplete,
  labelClausesWithModel,
  MIN_CONFIDENCE,
} from 'src/clauses/type-clauses-with-model.util';
import { openaiComplete } from 'src/extraction/openai-provider';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';
import { notFoundAs } from 'src/utils/not-found-as.util';

export type TypeVersionResult =
  | { status: 'off' }
  | { status: 'not-found' }
  | {
      status: 'done';
      documentVersionId: string;
      sent: number;
      subjects: number;
      inherited: number;
      typed: number;
      model: string;
    };

/** How many clauses of one version go to the model; the rest inherit. Keeps a 400-clause credit agreement affordable. */
const MAX_PER_VERSION = 240;
const MIN_TEXT = 40;

/** The model to use, or null when the workspace has not turned one on. Mirrors the extraction switch. */
export const selectComplete = (
  env: Record<string, string | undefined> = process.env,
): ChosenModel | null => {
  const choice = (env.AI_PROVIDER ?? 'off').trim().toLowerCase();
  const key = env.AI_API_KEY?.trim();
  if (!key) return null;
  const usage = usageBox();
  if (choice === 'anthropic') {
    const model = env.AI_MODEL?.trim() || 'claude-sonnet-5';
    return {
      complete: anthropicComplete(key, model, usage.set),
      model,
      provider: 'anthropic',
      lastUsage: usage.get,
    };
  }
  if (choice === 'openai') {
    const model = env.AI_MODEL?.trim() || 'gpt-4.1-mini';
    return {
      complete: openaiComplete(
        env.AI_BASE_URL?.trim() || 'https://api.openai.com/v1',
        key,
        model,
        fetch,
        usage.set,
      ),
      model,
      provider: 'openai',
      lastUsage: usage.get,
    };
  }
  return null;
};

type Row = {
  id: string;
  clausePath: string;
  heading: string | null;
  text: string;
  level: number;
  ordinal: number;
  clauseType: string;
  typeSource: string;
  subject: string | null;
};

/** Top-level and headed clauses first, then the longest sub-clauses, up to the cap. */
export const chooseForModel = (rows: Row[], max = MAX_PER_VERSION): Row[] => {
  const eligible = rows.filter(
    (r) => r.text.replace(/\s+/g, ' ').length >= MIN_TEXT,
  );
  const first = eligible.filter((r) => r.level <= 1 || r.heading);
  const rest = eligible
    .filter((r) => !first.includes(r))
    .sort((a, b) => b.text.length - a.text.length);
  return [...first, ...rest]
    .slice(0, max)
    .sort((a, b) => a.ordinal - b.ordinal);
};

/** The nearest ancestor by path with a subject, for sub-clauses the model did not see. */
export const inheritedSubject = (
  row: Row,
  subjects: Map<string, string>,
  rows: Row[],
): string | null => {
  const ancestors = rows
    .filter(
      (a) =>
        a.ordinal < row.ordinal &&
        a.level < row.level &&
        row.clausePath.startsWith(`${a.clausePath}.`),
    )
    .sort((a, b) => b.ordinal - a.ordinal);
  for (const a of ancestors) {
    const s = subjects.get(a.id);
    if (s) return s;
  }
  return null;
};

/** Names subjects and fills Other types for one version's clauses with the model, and writes the results back. */
export const typeVersionClausesWithModel = async (
  documentVersionId: string,
  chosen = selectComplete(),
): Promise<TypeVersionResult> => {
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
  if (!documentVersion) return { status: 'not-found' };
  const logged = withModelLog(chosen, {
    purpose: 'labels',
    contractId: documentVersion.contractId ?? null,
    documentVersionId,
  });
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
                clausePath: true,
                heading: true,
                text: true,
                level: true,
                ordinal: true,
                clauseType: true,
                typeSource: true,
                subject: true,
              },
            },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.documentClauses),
    ),
  };
  const rows: Row[] = (documentClauses?.edges ?? []).map((e) => ({
    id: e.node.id,
    clausePath: e.node.clausePath ?? '',
    heading: e.node.heading || null,
    text: e.node.text ?? '',
    level: e.node.level ?? 1,
    ordinal: e.node.ordinal ?? 0,
    clauseType: e.node.clauseType ?? 'OTHER',
    typeSource: e.node.typeSource ?? 'RULES',
    subject: e.node.subject || null,
  }));
  const sent = chooseForModel(rows);
  if (sent.length === 0)
    return {
      status: 'done',
      documentVersionId,
      sent: 0,
      subjects: 0,
      inherited: 0,
      typed: 0,
      model: chosen.model,
    };
  const labels = await labelClausesWithModel(sent, logged.complete);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const subjects = new Map<string, string>();
  let typed = 0,
    subjectsWritten = 0;
  for (const l of labels) {
    const row = byId.get(l.id);
    if (!row) continue;
    const data: Record<string, unknown> = {};
    if (l.subject) {
      data.subject = l.subject;
      data.subjectSource = 'MODEL';
      subjects.set(l.id, l.subject);
      subjectsWritten += 1;
    }
    if (l.summary) data.summary = l.summary;
    // Only an Other the rules left may change type, and only on a confident answer.
    if (
      row.clauseType === 'OTHER' &&
      row.typeSource === 'RULES' &&
      l.clauseType !== 'OTHER' &&
      l.confidence >= MIN_CONFIDENCE
    ) {
      data.clauseType = l.clauseType;
      data.typeSource = 'MODEL';
      typed += 1;
    }
    if (Object.keys(data).length > 0)
      await client.mutation({
        updateDocumentClause: { __args: { id: l.id, data }, id: true },
      });
  }
  for (const r of rows)
    if (r.subject && !subjects.has(r.id)) subjects.set(r.id, r.subject);
  let inherited = 0;
  for (const r of rows) {
    if (subjects.has(r.id) || r.level <= 1) continue;
    const s = inheritedSubject(r, subjects, rows);
    if (!s || s === r.subject) continue;
    await client.mutation({
      updateDocumentClause: {
        __args: { id: r.id, data: { subject: s, subjectSource: 'PARENT' } },
        id: true,
      },
    });
    inherited += 1;
  }
  return {
    status: 'done',
    documentVersionId,
    sent: sent.length,
    subjects: subjectsWritten,
    inherited,
    typed,
    model: chosen.model,
  };
};
