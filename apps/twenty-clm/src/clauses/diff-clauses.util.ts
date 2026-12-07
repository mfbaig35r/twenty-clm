/**
 * Clause-level difference between two versions of a document. Clauses are matched by identity (path and heading),
 * then by heading alone (renumbering), then by text similarity (moved or renumbered and edited). What remains is
 * added or removed. Changed clauses carry a word-level diff. Pure: no I/O.
 */
export type DiffClause = {
  id: string;
  clausePath: string;
  heading: string | null;
  number?: string | null;
  clauseType: string;
  text: string;
  sha256: string;
  ordinal: number | null;
};

export type WordRun = { kind: 'same' | 'added' | 'removed'; text: string };

export type ClauseChange = {
  status: 'added' | 'removed' | 'changed' | 'renumbered' | 'unchanged';
  from: DiffClause | null;
  to: DiffClause | null;
  /** 0 to 1 text similarity for matched clauses. */
  similarity: number;
  /** Word runs for changed clauses; empty otherwise. */
  words: WordRun[];
};

export type ClauseDiffSummary = {
  added: number;
  removed: number;
  changed: number;
  renumbered: number;
  unchanged: number;
};

const SIMILAR = 0.5;
const norm = (s: string | null | undefined) =>
  (s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const body = (c: DiffClause) =>
  c.heading && c.text.startsWith(c.heading)
    ? c.text.slice(c.heading.length)
    : c.text;
const tokens = (s: string) =>
  norm(s)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1);

/** Dice coefficient over word bigrams: cheap, order-aware enough to tell an edit from a different clause. */
export const similarity = (a: string, b: string): number => {
  const ta = tokens(a),
    tb = tokens(b);
  if (ta.length === 0 && tb.length === 0) return 1;
  if (ta.length < 2 || tb.length < 2)
    return ta.join(' ') === tb.join(' ') ? 1 : 0;
  const grams = (t: string[]) => {
    const m = new Map<string, number>();
    for (let i = 0; i < t.length - 1; i++) {
      const g = `${t[i]} ${t[i + 1]}`;
      m.set(g, (m.get(g) ?? 0) + 1);
    }
    return m;
  };
  const ga = grams(ta),
    gb = grams(tb);
  let shared = 0;
  for (const [g, n] of ga) shared += Math.min(n, gb.get(g) ?? 0);
  return (2 * shared) / (ta.length - 1 + (tb.length - 1));
};

/** Word-level diff by longest common subsequence, runs merged. Capped so a rewritten 40-page schedule stays cheap. */
export const diffWords = (a: string, b: string, cap = 4000): WordRun[] => {
  // Each token is a word with its trailing whitespace, so spaces never match on their own and split a change in two.
  const ta = a.match(/\S+\s*/g) ?? [];
  const tb = b.match(/\S+\s*/g) ?? [];
  const eq = (x: string, y: string) => x.trim() === y.trim();
  // The common head and tail are not part of the edit: take them off before the quadratic step.
  let head = 0;
  while (head < ta.length && head < tb.length && eq(ta[head], tb[head])) head++;
  let tail = 0;
  while (
    tail < ta.length - head &&
    tail < tb.length - head &&
    eq(ta[ta.length - 1 - tail], tb[tb.length - 1 - tail])
  )
    tail++;
  const wa = ta.slice(head, ta.length - tail).slice(0, cap);
  const wb = tb.slice(head, tb.length - tail).slice(0, cap);
  const n = wa.length,
    m = wb.length;
  const dp: Uint16Array[] = Array.from(
    { length: n + 1 },
    () => new Uint16Array(m + 1),
  );
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = eq(wa[i], wb[j])
        ? dp[i + 1][j + 1] + 1
        : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const runs: WordRun[] = [];
  const push = (kind: WordRun['kind'], text: string) => {
    const last = runs[runs.length - 1];
    if (last && last.kind === kind) last.text += text;
    else runs.push({ kind, text });
  };
  let i = 0,
    j = 0;
  while (i < n && j < m) {
    if (eq(wa[i], wb[j])) {
      push('same', wb[j]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      push('removed', wa[i]);
      i++;
    } else {
      push('added', wb[j]);
      j++;
    }
  }
  while (i < n) push('removed', wa[i++]);
  while (j < m) push('added', wb[j++]);
  const same = (t: string[]) =>
    t.length ? [{ kind: 'same' as const, text: t.join('') }] : [];
  return [
    ...same(tb.slice(0, head)),
    ...runs,
    ...same(tb.slice(tb.length - tail)),
  ];
};

/** Long unchanged stretches shortened to their first and last words, so a diff view shows the edits with context. */
export const condenseRuns = (runs: WordRun[], context = 12): WordRun[] =>
  runs.map((r, i) => {
    if (r.kind !== 'same') return r;
    const w = r.text.match(/\S+\s*/g) ?? [];
    if (w.length <= context * 2 + 4) return r;
    const first = i === 0 ? [] : w.slice(0, context);
    const last = i === runs.length - 1 ? [] : w.slice(-context);
    return {
      kind: 'same',
      text: `${first.join('')}${first.length || last.length ? ' […] ' : ''}${last.join('')}`,
    };
  });

export const diffClauses = (
  from: DiffClause[],
  to: DiffClause[],
): { changes: ClauseChange[]; summary: ClauseDiffSummary } => {
  const unmatchedFrom = new Set(from.map((c) => c.id));
  const unmatchedTo = new Set(to.map((c) => c.id));
  const pairs: {
    a: DiffClause;
    b: DiffClause;
    sim: number;
    renumbered: boolean;
  }[] = [];
  const pair = (a: DiffClause, b: DiffClause, renumbered: boolean) => {
    pairs.push({
      a,
      b,
      sim: a.sha256 === b.sha256 ? 1 : similarity(body(a), body(b)),
      renumbered,
    });
    unmatchedFrom.delete(a.id);
    unmatchedTo.delete(b.id);
  };

  // 1. Same path and heading. Paths repeat when exhibits restart their numbering, so when a key is not unique the
  //    texts must also look alike; otherwise the clause waits for the text match in step 3.
  const key = (c: DiffClause) => `${c.clausePath}|${norm(c.heading)}`;
  const toByKey = new Map<string, DiffClause[]>();
  for (const c of to) toByKey.set(key(c), [...(toByKey.get(key(c)) ?? []), c]);
  const fromKeyCount = new Map<string, number>();
  for (const c of from)
    fromKeyCount.set(key(c), (fromKeyCount.get(key(c)) ?? 0) + 1);
  for (const a of from) {
    const candidates = (toByKey.get(key(a)) ?? []).filter((b) =>
      unmatchedTo.has(b.id),
    );
    if (candidates.length === 0) continue;
    const unique = candidates.length === 1 && fromKeyCount.get(key(a)) === 1;
    const scored = candidates
      .map((b) => ({
        b,
        sim: a.sha256 === b.sha256 ? 1 : similarity(body(a), body(b)),
      }))
      .sort((x, y) => y.sim - x.sim);
    if (unique || scored[0].sim >= SIMILAR) pair(a, scored[0].b, false);
  }
  // 2. Same heading, different path: renumbered. Only when the heading is unique on both sides.
  const headingCount = (list: DiffClause[]) => {
    const m = new Map<string, number>();
    for (const c of list)
      if (c.heading) m.set(norm(c.heading), (m.get(norm(c.heading)) ?? 0) + 1);
    return m;
  };
  const hf = headingCount(from),
    ht = headingCount(to);
  for (const a of from) {
    if (
      !unmatchedFrom.has(a.id) ||
      !a.heading ||
      hf.get(norm(a.heading)) !== 1 ||
      ht.get(norm(a.heading)) !== 1
    )
      continue;
    const b = to.find(
      (c) => unmatchedTo.has(c.id) && norm(c.heading) === norm(a.heading),
    );
    if (b) pair(a, b, true);
  }
  // 3. Best remaining text match above the threshold, greedy by similarity.
  const candidates: { a: DiffClause; b: DiffClause; sim: number }[] = [];
  for (const a of from)
    if (unmatchedFrom.has(a.id))
      for (const b of to)
        if (unmatchedTo.has(b.id)) {
          const sim = a.sha256 === b.sha256 ? 1 : similarity(body(a), body(b));
          if (sim >= SIMILAR) candidates.push({ a, b, sim });
        }
  candidates.sort((x, y) => y.sim - x.sim);
  for (const c of candidates)
    if (unmatchedFrom.has(c.a.id) && unmatchedTo.has(c.b.id))
      pair(c.a, c.b, c.a.clausePath !== c.b.clausePath);

  const changes: ClauseChange[] = [];
  for (const p of pairs) {
    const same = p.a.sha256 === p.b.sha256 || norm(p.a.text) === norm(p.b.text);
    const status: ClauseChange['status'] = same
      ? p.renumbered
        ? 'renumbered'
        : 'unchanged'
      : 'changed';
    changes.push({
      status,
      from: p.a,
      to: p.b,
      similarity: p.sim,
      words:
        status === 'changed'
          ? diffWords(body(p.a).trim(), body(p.b).trim())
          : [],
    });
  }
  for (const a of from)
    if (unmatchedFrom.has(a.id))
      changes.push({
        status: 'removed',
        from: a,
        to: null,
        similarity: 0,
        words: [],
      });
  for (const b of to)
    if (unmatchedTo.has(b.id))
      changes.push({
        status: 'added',
        from: null,
        to: b,
        similarity: 0,
        words: [],
      });
  // Document order of the newer version, removed clauses where they used to sit.
  const order = (c: ClauseChange) => (c.to ?? c.from)!.ordinal ?? 0;
  changes.sort(
    (x, y) => order(x) - order(y) || (x.status === 'removed' ? -1 : 1),
  );
  const summary: ClauseDiffSummary = {
    added: 0,
    removed: 0,
    changed: 0,
    renumbered: 0,
    unchanged: 0,
  };
  for (const c of changes) summary[c.status] += 1;
  return { changes, summary };
};
