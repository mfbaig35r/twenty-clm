import { type ExecutedPick } from 'src/types/executed-pick';

// "/s/ Jane Roe", a typed conformed signature.
const CONFORMED = /\/s\/\s*[A-Z][A-Za-z.'’-]+(?:\s+[A-Z][A-Za-z.'’-]+)+/;
// "By: ________", a signature line left blank.
const BLANK_LINE = /\b(?:By|Signature|Name)\s*:?\s*_{4,}/i;
const DRAFT_MARK = /\b(?:draft|for discussion|subject to review|form of)\b/i;
const EXECUTION = /\b(?:execution version|executed|in witness whereof)\b/i;

/**
 * Signals that a copy is the executed one: a conformed signature (/s/ and a name), the words of execution, being a
 * PDF; against it, a draft marking near the top, signature lines left blank. Scored per copy; the executed copy is
 * the one scoring highest, only when it leads and reads as signed. Signals, not proof: a person confirms.
 */
export const pickExecuted = (
  copies: readonly { id: string; text: string; fileType: string }[],
): ExecutedPick => {
  const signals = copies.map(({ id, text, fileType }) => {
    const reasons: string[] = [];
    let score = 0;
    const head = text.slice(0, 1500);
    const tail = text.slice(-4000);
    if (CONFORMED.test(tail)) {
      score += 3;
      reasons.push('signed (/s/ and a name)');
    }
    if (EXECUTION.test(text)) {
      score += 1;
      reasons.push('words of execution');
    }
    if (fileType === 'application/pdf' || fileType.endsWith('.pdf')) {
      score += 1;
      reasons.push('a PDF');
    }
    if (DRAFT_MARK.test(head)) {
      score -= 3;
      reasons.push('marked as a draft');
    }
    if (BLANK_LINE.test(tail)) {
      score -= 2;
      reasons.push('signature lines left blank');
    }
    return { id, score, reasons };
  });
  const ranked = [...signals].sort((a, b) => b.score - a.score);
  const [top, next] = ranked;
  const executedId =
    top && top.score >= 3 && (!next || top.score > next.score) ? top.id : null;
  return { executedId, signals };
};
