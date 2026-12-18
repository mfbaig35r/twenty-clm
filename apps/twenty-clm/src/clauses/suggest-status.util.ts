import { type RuleProposal } from 'src/types/rule-proposal';

const DRAFT_MARK = /\b(draft|for discussion|subject to review|form of)\b/i;
// "/s/ Jane Roe": a conformed signature, up to four words of name, stopping before a signature-block label.
const CONFORMED =
  /\/s\/\s*((?:(?!By\b|Name\b|Title\b|Its\b|Date\b)[A-Z][A-Za-z.'’-]*\s*){1,4})/;
// Only the explicit marking: "executed" alone appears in drafts too ("may be executed in counterparts").
const EXECUTED = /\bexecution (version|copy)\b/i;

/**
 * A status suggestion from what the documents show, for a contract with none: marked as a draft is Draft; an end
 * date that has passed is Expired; signed (a conformed signature, an "Execution Version" marking, or a version stored as the
 * signed copy) with no end date passed is Active. Nothing when the signs say nothing. A suggestion, for a person.
 */
export const suggestStatus = (input: {
  text: string;
  signedVersion: boolean;
  endDate: string | null;
  today: string;
}): RuleProposal | null => {
  const head = input.text.slice(0, 1500);
  const tail = input.text.slice(-4000);
  const draft = head.match(DRAFT_MARK);
  if (draft && !input.signedVersion)
    return {
      field: 'status',
      value: 'DRAFT',
      quote: `Marked "${draft[0]}" at the top of the document`,
      clauseId: null,
      confidence: 0.7,
    };
  if (input.endDate && input.endDate < input.today)
    return {
      field: 'status',
      value: 'EXPIRED',
      quote: `The end date, ${input.endDate}, has passed`,
      clauseId: null,
      confidence: 0.8,
    };
  const conformed = tail.match(CONFORMED)?.[1]?.trim();
  const signedBy = conformed
    ? `/s/ ${conformed}`
    : EXECUTED.test(head)
      ? 'marked as the execution version'
      : null;
  if (input.signedVersion || signedBy)
    return {
      field: 'status',
      value: 'ACTIVE',
      quote: input.endDate
        ? `Signed (${input.signedVersion ? 'stored as the signed copy' : signedBy}); the end date, ${input.endDate}, is ahead`
        : `Signed (${input.signedVersion ? 'stored as the signed copy' : signedBy}); no end date read`,
      clauseId: null,
      confidence: 0.7,
    };
  return null;
};
