import { type ClauseType } from 'src/clauses/clause-types';

/** Heading rules first, then the opening of the body. Order matters: the first match wins. */
const RULES: [RegExp, ClauseType][] = [
  [/\bdefinitions?\b|\binterpretation\b|defined terms/i, 'DEFINITIONS'],
  [/^(the )?parties\b|\bpreamble\b/i, 'PARTIES'],
  [/\brecitals?\b|\bbackground\b|\bwhereas\b/i, 'RECITALS'],
  [/\btermination\b|\bterminate\b|\bexpir/i, 'TERMINATION'],
  [/\bterm\b|\bduration\b|\brenewal\b|\bcommencement\b/i, 'TERM'],
  [/attorneys?['’]?\s*fees|legal fees|prevailing party/i, 'DISPUTES'],
  [/\bpric(e|ing)\b|\bfees?\b|\brates?\b|\bcharges\b/i, 'PRICING'],
  [/\bpayment\b|\binvoic|\bbilling\b/i, 'PAYMENT'],
  [/\bconfidential|\bnon-?disclosure\b|\bsecrecy\b/i, 'CONFIDENTIALITY'],
  [/intellectual property|\bip rights\b|\bpatent|\bcopyright|\btrademark|\blicen[cs]e grant\b|\bownership of/i, 'INTELLECTUAL_PROPERTY'],
  [/\bindemnif|\bhold harmless\b/i, 'INDEMNITY'],
  [/limitation of liability|\bliabilit(y|ies)\b(?! (company|partnership))|consequential damages|exclusion of/i, 'LIABILITY'],
  [/\bwarrant|\brepresentations?\b|\bdisclaimer\b/i, 'WARRANTIES'],
  [/governing law|\bapplicable law\b|\bchoice of law\b|\bjurisdiction\b/i, 'GOVERNING_LAW'],
  [/\bdisputes?\b|\barbitration\b|\bmediation\b|\bvenue\b/i, 'DISPUTES'],
  [/\bnotices?\b/i, 'NOTICES'],
  [/\bassign|\bsubcontract|\bsuccessors\b|change of control/i, 'ASSIGNMENT'],
  [/force majeure|\bact of god\b/i, 'FORCE_MAJEURE'],
  [/\binsurance\b/i, 'INSURANCE'],
  [/data protection|\bgdpr\b|personal data|\bprivacy\b|data processing/i, 'DATA_PROTECTION'],
  [/non-?compet|non-?solicit|\bexclusivity\b/i, 'NON_COMPETE'],
  [/in witness whereof|\bsignatures?\b|\bexecuted\b|\bsigned by\b/i, 'SIGNATURES'],
  [/^(schedule|exhibit|annex|appendix|attachment)\b/i, 'SCHEDULE'],
];

/** Without a heading, only the opening of the body decides, and only on phrases that name the clause rather than mention a topic. */
const BODY_RULES: [RegExp, ClauseType][] = [
  [/^whereas\b/i, 'RECITALS'],
  [/in witness whereof/i, 'SIGNATURES'],
  [/shall be governed by|governed by and construed/i, 'GOVERNING_LAW'],
  [/shall (defend, )?indemnify|agrees to indemnify|hold harmless/i, 'INDEMNITY'],
  [/limitation of liability|in no event shall .{0,60}be liable|consequential damages/i, 'LIABILITY'],
  [/force majeure/i, 'FORCE_MAJEURE'],
  [/shall (keep|hold|maintain) .{0,40}confiden|confidential information/i, 'CONFIDENTIALITY'],
  [/may terminate|shall terminate|right to terminate/i, 'TERMINATION'],
  [/shall pay|invoice/i, 'PAYMENT'],
  [/notices? (shall|must) be|all notices/i, 'NOTICES'],
  [/may not assign|shall not assign/i, 'ASSIGNMENT'],
  [/represents and warrants/i, 'WARRANTIES'],
  [/(the following terms|as used (herein|in this agreement)).{0,40}(mean|meaning)|shall have the (following )?meaning/i, 'DEFINITIONS'],
];

export const classifyClause = (heading: string | null, text: string): ClauseType => {
  const head = heading ?? '';
  for (const [pattern, type] of RULES) if (head && pattern.test(head)) return type;
  const opening = text.slice(0, 300);
  for (const [pattern, type] of BODY_RULES) if (pattern.test(opening)) return type;
  return 'OTHER';
};
