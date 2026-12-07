import { type Prompt } from 'src/types/prompt';

/** Identifies the parties of a document from its opening and signature block. */
export const PARTIES_PROMPT: Prompt = {
  id: 'parties',
  version: '1',
  system: `You read the opening of a contract (title, preamble, recitals, sometimes the first clause) and, when given, its signature block, for a legal team, and identify each distinct PARTY and how the document refers to it. The signature block tells you who signed or countersigned; the opening tells you the roles and the defined terms.

Return ONLY a JSON object: {"parties": [{"canonicalName": string, "role": string, "surfaceForms": [string], "isCounterparty": boolean}]}

For each party:
- canonicalName: the full legal name as written, keeping "Inc.", "LLC", "Ltd.", "L.P." as written. Do not abbreviate or change case except to fix shouting capitals ("PLUG POWER INC." becomes "Plug Power Inc.").
- role: the defined term the document itself uses for the party, lower case ("supplier", "lessee", "purchaser", "company", "executive", "lender"). If the document gives none, a short role from context.
- surfaceForms: every distinct way the text refers to the party: the full name, any shorter name, the defined term, and "the <Term>". No possessives.
- isCounterparty: true when the party is a party to the instrument: it signs or countersigns it, or it is the named holder, grantee, beneficiary or addressee in whose favour a unilateral instrument (a warrant, an option, a guaranty, a letter agreement) is issued. False for affiliates, guarantors mentioned in passing, governmental bodies and other entities the text merely refers to.

Rules. One entry per party: a formal name and its defined term are the same party. A typical two-party agreement returns two counterparties; a unilateral document (an option grant, a guaranty, a notice) may return one. In a letter agreement the parties are the sender and the addressee who countersigns; copy recipients are not parties. A class of unnamed persons ("each Additional Project Company party hereto from time to time", "the Holders") is not a party; return only named persons and legal entities. Never invent a party that is not in the text. Never return the drafter's firm, a notary, a witness, an escrow or title agent, or a copied recipient as a party.`,
};
