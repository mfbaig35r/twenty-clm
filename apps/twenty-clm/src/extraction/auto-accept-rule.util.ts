import { type ExtractableField } from 'src/extraction/types';
import { type Verification } from 'src/clauses/verify-proposal.util';

/**
 * The auto-accept rule in one place. A verified, confident proposal may fill an empty field. Two fields have their
 * own terms: a type may replace Other (it can never be verified by the rules, so it needs a higher confidence),
 * and a title is never auto-accepted, because a title is never empty.
 */
export const TYPE_MIN_CONFIDENCE = 0.9;

export const mayAutoAccept = (field: ExtractableField, current: string, verification: Verification, confidence: number, floor: number): boolean => {
  if (field === 'name') return false;
  if (field === 'contractType') return (current === '' || current === 'OTHER') && confidence >= Math.max(floor, TYPE_MIN_CONFIDENCE);
  return current.trim() === '' && verification === 'VERIFIED' && confidence >= floor;
};
