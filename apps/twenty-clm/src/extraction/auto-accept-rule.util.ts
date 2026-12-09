import { type ExtractableField } from 'src/extraction/types';
import { type Verification } from 'src/clauses/verify-proposal.util';

/**
 * The auto-accept rule in one place. A verified, confident proposal may fill an empty field. Two fields have their
 * own terms: a type may replace Other (it can never be verified by the rules, so it needs a higher confidence),
 * and a title is auto-accepted only over a placeholder (a filing label or a caption), never over a real one.
 */
export const TYPE_MIN_CONFIDENCE = 0.9;
export const TITLE_MIN_CONFIDENCE = 0.9;

/**
 * A title the seed or the segmenter made up for want of a real one: a filing label ("Exhibit 10.1 (filed
 * 2020-06-05)"), a bracketed caption, an attachment heading, a form line, a numbered section. Such a title may
 * be replaced by a confident proposal; a real title never is.
 */
export const isPlaceholderTitle = (title: string): boolean => {
  const t = title.trim();
  return (
    t === '' ||
    /^exhibit\s+\d/i.test(t) ||
    /^\[.*\]$/.test(t) ||
    /^attachments?\b/i.test(t) ||
    /^target number of/i.test(t) ||
    /^\d+\.\s/.test(t) ||
    /signature page/i.test(t) ||
    /full address|please include/i.test(t)
  );
};

export type AutoAcceptContext = { intent?: string | null; value?: string };

/** The eval of 2026-12-06 found end dates and values from amendments to be interim deadlines and sub-amounts, not the contract's; they wait for a person. */
export const mayAutoAccept = (
  field: ExtractableField,
  current: string,
  verification: Verification,
  confidence: number,
  floor: number,
  context: AutoAcceptContext = {},
): boolean => {
  if (field === 'name')
    return (
      isPlaceholderTitle(current) &&
      confidence >= Math.max(floor, TITLE_MIN_CONFIDENCE)
    );
  if (field === 'contractType')
    return (
      (current === '' || current === 'OTHER') &&
      confidence >= Math.max(floor, TYPE_MIN_CONFIDENCE)
    );
  if (
    (field === 'endDate' || field === 'value') &&
    context.intent &&
    context.intent !== 'PRIMARY_CONTRACT'
  )
    return false;
  if (field === 'value') {
    const amount = Number((context.value ?? '').replace(/[^\d.]/g, ''));
    if (!Number.isFinite(amount) || amount < 1000) return false;
  }
  return (
    current.trim() === '' && verification === 'VERIFIED' && confidence >= floor
  );
};
