import { type SegmentedClause } from 'src/clauses/segment-docx.util';

/** What a re-cut needs to know about a clause row it is about to replace. */
export type OldClause = {
  id: string;
  ordinal: number;
  clausePath: string;
  charStart: number;
  charEnd: number;
  sha256: string;
  clauseType: string;
  typeSource: string;
  subject: string;
  subjectSource: string;
};

export type MatchHow = 'hash' | 'path' | 'overlap' | 'position' | 'none';

export type Match = {
  oldId: string;
  /** Ordinal of the new clause the old one maps to; null when nothing contains it. */
  newOrdinal: number | null;
  how: MatchHow;
};

const overlapOf = (
  a: { charStart: number; charEnd: number },
  b: { charStart: number; charEnd: number },
): number =>
  Math.max(
    0,
    Math.min(a.charEnd, b.charEnd) - Math.max(a.charStart, b.charStart),
  );

/**
 * Maps each old clause to the new clause that replaces it, strongest evidence first: identical text, then the
 * same path over the same span, then the new clause holding most of the old span, then the new clause the old
 * one started inside (which is where a page-number clause's empty span sits). Pure, deterministic, one-to-many
 * allowed only in the last step: a new clause may absorb several old ones, but text and path matches are
 * one-to-one so a repeated boilerplate paragraph cannot pull every twin onto one row.
 */
export const matchClauses = (
  old: readonly OldClause[],
  fresh: readonly SegmentedClause[],
): Match[] => {
  const taken = new Set<number>();
  const byHash = new Map<string, SegmentedClause[]>();
  for (const c of fresh)
    byHash.set(c.sha256, [...(byHash.get(c.sha256) ?? []), c]);
  const matches = new Map<string, Match>();

  for (const o of old) {
    const twin = (byHash.get(o.sha256) ?? []).find(
      (c) => !taken.has(c.ordinal),
    );
    if (twin) {
      taken.add(twin.ordinal);
      matches.set(o.id, { oldId: o.id, newOrdinal: twin.ordinal, how: 'hash' });
    }
  }
  for (const o of old) {
    if (matches.has(o.id)) continue;
    const same = fresh.find(
      (c) =>
        !taken.has(c.ordinal) &&
        c.clausePath === o.clausePath &&
        overlapOf(o, c) > 0,
    );
    if (same) {
      taken.add(same.ordinal);
      matches.set(o.id, { oldId: o.id, newOrdinal: same.ordinal, how: 'path' });
    }
  }
  for (const o of old) {
    if (matches.has(o.id)) continue;
    const span = o.charEnd - o.charStart;
    let best: SegmentedClause | null = null;
    let bestOverlap = 0;
    for (const c of fresh) {
      const v = overlapOf(o, c);
      if (v > bestOverlap) {
        best = c;
        bestOverlap = v;
      }
    }
    if (best && span > 0 && bestOverlap >= span / 2) {
      matches.set(o.id, {
        oldId: o.id,
        newOrdinal: best.ordinal,
        how: 'overlap',
      });
      continue;
    }
    // The clause the old span starts inside, or, for a span that sits between clauses (a page number the
    // furniture rule now skips), the clause just before it: whatever pointed at the page number belongs there.
    const holder =
      fresh.find(
        (c) => c.charStart <= o.charStart && o.charStart < c.charEnd,
      ) ?? [...fresh].reverse().find((c) => c.charStart <= o.charStart);
    matches.set(o.id, {
      oldId: o.id,
      newOrdinal: holder ? holder.ordinal : null,
      how: holder ? 'position' : 'none',
    });
  }
  return old.map((o) => matches.get(o.id)!);
};

/**
 * What a new clause inherits from the old one it replaces: the model's type and subject, when the model gave
 * them and the two clauses are the same text or span. Rules results are not carried; the new rules stand.
 */
export const carryOver = (
  o: OldClause,
  how: MatchHow,
): { clauseType?: string; subject?: string } => {
  if (how === 'position' || how === 'none') return {};
  return {
    ...(o.typeSource === 'MODEL' ? { clauseType: o.clauseType } : {}),
    ...(o.subjectSource === 'MODEL' && o.subject ? { subject: o.subject } : {}),
  };
};
