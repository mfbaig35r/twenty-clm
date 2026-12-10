import { CoreApiClient } from 'twenty-client-sdk/core';

import { loadVersionClauses } from 'src/clauses/load-version-clauses.util';
import { loadVersionForPass } from 'src/clauses/load-version-for-pass.util';
import {
  labelClausesWithModel,
  MIN_CONFIDENCE,
  type ModelLabel,
} from 'src/clauses/type-clauses-with-model.util';
import { recordModelCall, withModelLog } from 'src/model/model-call-log.util';
import { selectComplete } from 'src/model/select-model';
import { LABELS_PROMPT } from 'src/prompts/labels.prompt';
import { type ClauseRow } from 'src/types/clause-row';
import { type ModelPassResult } from 'src/types/model-pass-result';
import { PAGE } from 'src/utils/page-all.util';

export type TypeVersionResult = ModelPassResult<{
  documentVersionId: string;
  sent: number;
  subjects: number;
  inherited: number;
  typed: number;
  model: string;
  /** Set when the model stopped answering part-way; what it did answer was written. */
  failure?: string;
}>;

/** How many clauses of one version go to the model; the rest inherit. Keeps a 400-clause credit agreement affordable. */
const MAX_PER_VERSION = 240;
const MIN_TEXT = 40;
/** Per-clause writes go out this many at a time: the app shares a 500-requests-a-minute budget with everything else. */
const CONCURRENT_WRITES = 10;

type Row = Pick<
  ClauseRow,
  | 'id'
  | 'clausePath'
  | 'heading'
  | 'text'
  | 'level'
  | 'ordinal'
  | 'clauseType'
  | 'typeSource'
  | 'subject'
>;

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

/** Ids grouped by the value they all take, so one bulk update serves each group. */
const groupIds = <V>(entries: [string, V][]): Map<V, string[]> => {
  const groups = new Map<V, string[]>();
  for (const [id, value] of entries)
    groups.set(value, [...(groups.get(value) ?? []), id]);
  return groups;
};

/** One bulk update per distinct value, each in pages of ids, instead of one request per clause. */
const updateClausesByValue = async (
  client: CoreApiClient,
  groups: Map<string, string[]>,
  data: (value: string) => Record<string, unknown>,
): Promise<void> => {
  for (const [value, ids] of groups)
    for (let i = 0; i < ids.length; i += PAGE)
      await client.mutation({
        updateDocumentClauses: {
          __args: {
            filter: { id: { in: ids.slice(i, i + PAGE) } },
            data: data(value),
          },
          id: true,
        },
      });
};

/** Runs the tasks a few at a time, in order of submission, and waits for all of them. */
const inChunks = async (
  tasks: (() => Promise<unknown>)[],
  size: number,
): Promise<void> => {
  for (let i = 0; i < tasks.length; i += size)
    await Promise.all(tasks.slice(i, i + size).map((task) => task()));
};

/** Names subjects and fills Other types for one version's clauses with the model, and writes the results back. */
export const typeVersionClausesWithModel = async (
  documentVersionId: string,
  chosen = selectComplete(),
  client: CoreApiClient = new CoreApiClient({ runAs: 'application' }),
): Promise<TypeVersionResult> => {
  if (!chosen) return { status: 'off' };
  const version = await loadVersionForPass(client, documentVersionId);
  if (!version) return { status: 'not-found' };
  const logged = withModelLog(
    chosen,
    LABELS_PROMPT,
    {
      contractId: version.contractId,
      documentVersionId,
    },
    (record, context) => recordModelCall(record, context, client),
  );
  const rows = await loadVersionClauses(client, documentVersionId);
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
  const { labels, failure } = await labelClausesWithModel(
    sent,
    logged.complete,
  );
  const byId = new Map(rows.map((r) => [r.id, r]));
  const subjects = new Map<string, string>();
  const typeChanges: [string, string][] = [];
  const perClause: { label: ModelLabel; data: Record<string, unknown> }[] = [];
  for (const label of labels) {
    const row = byId.get(label.id);
    if (!row) continue;
    // Subject and summary differ for every clause, so each is its own write.
    const data: Record<string, unknown> = {};
    if (label.subject) {
      data.subject = label.subject;
      data.subjectSource = 'MODEL';
      subjects.set(label.id, label.subject);
    }
    if (label.summary) data.summary = label.summary;
    if (Object.keys(data).length > 0) perClause.push({ label, data });
    // Only an Other the rules left may change type, and only on a confident answer. Types take a handful of
    // values, so they are written in bulk, one request per type.
    if (
      row.clauseType === 'OTHER' &&
      row.typeSource === 'RULES' &&
      label.clauseType !== 'OTHER' &&
      label.confidence >= MIN_CONFIDENCE
    )
      typeChanges.push([label.id, label.clauseType]);
  }
  await inChunks(
    perClause.map(
      ({ label, data }) =>
        () =>
          client.mutation({
            updateDocumentClause: { __args: { id: label.id, data }, id: true },
          }),
    ),
    CONCURRENT_WRITES,
  );
  await updateClausesByValue(client, groupIds(typeChanges), (clauseType) => ({
    clauseType,
    typeSource: 'MODEL',
  }));

  // Sub-clauses the model did not see take the nearest labelled ancestor's subject. Many share one, so these
  // writes group by subject value.
  for (const r of rows)
    if (r.subject && !subjects.has(r.id)) subjects.set(r.id, r.subject);
  const inheritedChanges: [string, string][] = [];
  for (const r of rows) {
    if (subjects.has(r.id) || r.level <= 1) continue;
    const s = inheritedSubject(r, subjects, rows);
    if (!s || s === r.subject) continue;
    inheritedChanges.push([r.id, s]);
  }
  await updateClausesByValue(client, groupIds(inheritedChanges), (subject) => ({
    subject,
    subjectSource: 'PARENT',
  }));
  return {
    status: 'done',
    documentVersionId,
    sent: sent.length,
    subjects: perClause.filter((p) => p.label.subject).length,
    inherited: inheritedChanges.length,
    typed: typeChanges.length,
    model: chosen.model,
    ...(failure ? { failure } : {}),
  };
};
