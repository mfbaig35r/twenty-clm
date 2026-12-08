import { Response } from 'twenty-sdk/logic-function';

/** A caveat the caller must pass on to the user; `code` is stable, `message` is for people. */
export type Warning = { code: string; message: string };

/**
 * Every list route answers in this shape so a client never has to guess whether it saw everything.
 * `total` is null with `totalKind` 'unknown' when the platform could not count; `complete` is true only when
 * there is no further page and no server-side cap trimmed the list.
 */
export type ListEnvelope<T> = {
  items: T[];
  returned: number;
  total: number | null;
  totalKind: 'exact' | 'estimate' | 'unknown';
  nextCursor: string | null;
  complete: boolean;
  warnings: Warning[];
};

export const listEnvelope = <T>(
  items: T[],
  total: number | null | undefined,
  nextCursor: string | null | undefined,
  warnings: Warning[] = [],
  capped = false,
): ListEnvelope<T> => ({
  items,
  returned: items.length,
  total: total ?? null,
  totalKind: total === null || total === undefined ? 'unknown' : 'exact',
  nextCursor: nextCursor ?? null,
  complete: !nextCursor && !capped,
  warnings,
});

export const clampLimit = (
  value: unknown,
  fallback: number,
  max: number,
): number => {
  const n = typeof value === 'number' ? Math.trunc(value) : fallback;
  return Math.min(Math.max(1, Number.isFinite(n) ? n : fallback), max);
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
/** An ISO calendar date or undefined; anything else is reported by the caller as invalid input. */
export const isoDate = (value: unknown): string | undefined | 'invalid' => {
  if (value === undefined || value === null || value === '') return undefined;
  return typeof value === 'string' &&
    ISO_DATE.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
    ? value
    : 'invalid';
};

export const today = (): string => new Date().toISOString().slice(0, 10);

export const badRequest = (message: string, details?: unknown): Response =>
  new Response(JSON.stringify({ error: message, details }), {
    status: 400,
    headers: { 'content-type': 'application/json' },
  });

/** Stable warning for a cap that applied; the list is honest about being cut. */
export const cappedWarning = (what: string, cap: number): Warning => ({
  code: 'capped',
  message: `${what} is limited to ${cap} per call; use the cursor for the rest`,
});
