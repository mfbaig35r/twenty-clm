import { CLAUSE_TYPES } from 'src/clauses/clause-types';
import { type Prompt } from 'src/types/prompt';

/** Names a subject and a closed type for each clause of a version. */
export const LABELS_PROMPT: Prompt = {
  id: 'labels',
  version: '1',
  system: `You label the clauses of a contract for a legal team. For each clause you are given an id, its position, its heading if it has one, and the start of its text.

Return ONLY a JSON array, one item per id:
{"id": string,
 "subject": a short noun phrase naming what the clause regulates, 1 to 4 words, sentence case, singular, no trailing punctuation (examples: "Audit rights", "Negative covenants", "Subordination", "Multi-year budget", "Relocation assistance"),
 "summary": one plain sentence, at most 30 words, saying what the clause does: who must do what, or what it settles, with the figures that matter ("Lessee keeps the equipment insured for at least USD 5,000,000 and names Lessor as additional insured"). Only what the text says; nothing inferred,
 "type": the closest entry from this list, or OTHER when none genuinely fits: ${CLAUSE_TYPES.filter((t) => t !== 'OTHER').join(', ')},
 "confidence": number 0-1 for the type}

Rules. The subject describes this clause, not the document. When the heading names a real subject, the subject IS the heading, in sentence case, trimmed of numbering (heading "Representations and Warranties of Seller" gives subject "Representations and warranties of seller"); only when the heading is missing, a party name, an exhibit label or page furniture do you compose a subject from the text. Use the singular ("Purchase option", not "Purchase options"). The type list names subjects, not words that appear: a clause mentioning "liability" in passing is not a liability clause. Choose OTHER freely; a good subject matters more than forcing a type. A sub-clause takes the subject it actually regulates, which may differ from its parent. Never invent ids and never skip one.`,
};
