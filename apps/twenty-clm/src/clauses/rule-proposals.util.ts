import { counterpartyByElimination } from 'src/clauses/verify-proposal.util';
import { type RuleProposal } from 'src/types/rule-proposal';

type Clause = { id: string; ordinal: number; text: string };
type Fact = {
  documentClauseId: string | null;
  entityType: string;
  value: string;
  normalizedValue: string;
  entityRole: string | null;
  otherNames: string[];
};

// "dated as of", "effective as of", "made and entered into as of", "made this 2nd day of": what dates an agreement.
const DATING = /\b(dated|effective|made|entered into|executed)\b[^.;]{0,60}$/i;
// "pursuant to a Master Agreement dated", "under the Credit Agreement dated": the date of another agreement.
const OTHER_AGREEMENT =
  /\b(pursuant to|under|to|of|amends?)\s+(a|an|the|that certain)\s+[^.;]{0,80}\bdated\b[^.;]{0,20}$/i;

/** The window before a value, started at a word, so a quote never opens mid-word. */
const lead = (text: string, at: number, size = 80) => {
  const from = Math.max(0, at - size);
  const space = from === 0 ? 0 : text.indexOf(' ', from);
  return text.slice(space < 0 || space > at ? from : space, at).trimStart();
};
const OPENING_CLAUSES = 4;

/**
 * What the rules alone can propose for a contract's empty fields, from the facts cut out of its clauses: the
 * effective date (a date the opening clauses give as the agreement's date), the governing law (the first one
 * stated) and, when our own entities are named, the counterparty (the party in the opening who is not us). No
 * model; each value cites the passage it was read from. A field already filled is left alone. A date or a law read
 * verbatim from its clause is as sure as the rules get (0.9, so a checked sample can carry the rest); a counterparty
 * chosen by elimination is less so (0.7), and stays one decision at a time.
 */
export const ruleProposals = (input: {
  clauses: readonly Clause[];
  facts: readonly Fact[];
  ourEntities: readonly string[];
  filled: ReadonlySet<string>;
}): RuleProposal[] => {
  const out: RuleProposal[] = [];
  const clauseById = new Map(input.clauses.map((c) => [c.id, c]));
  const opening = new Set(
    [...input.clauses]
      .sort((a, b) => a.ordinal - b.ordinal)
      .slice(0, OPENING_CLAUSES)
      .map((c) => c.id),
  );
  if (!input.filled.has('effectiveDate'))
    for (const f of input.facts) {
      if (
        f.entityType !== 'DATE' ||
        !f.documentClauseId ||
        !opening.has(f.documentClauseId)
      )
        continue;
      const text = clauseById.get(f.documentClauseId)?.text ?? '';
      const at = text.indexOf(f.value);
      const before = at < 0 ? '' : lead(text, at, 120);
      if (at < 0 || !DATING.test(before) || OTHER_AGREEMENT.test(before))
        continue;
      out.push({
        field: 'effectiveDate',
        value: f.normalizedValue,
        quote: `${lead(text, at)}${f.value}`.trim(),
        clauseId: f.documentClauseId,
        confidence: 0.9,
      });
      break;
    }
  if (!input.filled.has('governingLaw')) {
    const law = input.facts.find((f) => f.entityType === 'GOVERNING_LAW');
    if (law)
      out.push({
        field: 'governingLaw',
        value: law.normalizedValue,
        quote: law.value,
        clauseId: law.documentClauseId,
        confidence: 0.9,
      });
  }
  if (!input.filled.has('counterpartyName') && input.ourEntities.length) {
    const parties = input.facts.filter(
      (f) =>
        f.entityType === 'PARTY' &&
        f.documentClauseId &&
        opening.has(f.documentClauseId),
    );
    const other = counterpartyByElimination(
      parties.map((p) => ({
        name: p.normalizedValue || p.value,
        aliases: p.otherNames,
        role: p.entityRole ?? '',
      })),
      [...input.ourEntities],
    );
    const fact = other
      ? parties.find((p) => (p.normalizedValue || p.value) === other.name)
      : undefined;
    if (other && fact)
      out.push({
        field: 'counterpartyName',
        value: other.name,
        quote: fact.value,
        clauseId: fact.documentClauseId,
        confidence: 0.7,
      });
  }
  return out;
};
