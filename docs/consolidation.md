# Counterparty consolidation

Written 2026-12-06. The code is `apps/twenty-clm/src/consolidation/` and the two routes under `/s/consolidation/`.

## What it is

Contracts point at Twenty's own Companies and People. Values arrive from documents in whatever spelling the
drafter used, and the auto-accept sweep created a Company or Person for each new counterparty name. After a
repository load the same party exists several times: `GE Fuel Cell Systems, L.L.C` and `GE FUEL CELL SYSTEMS,
LLC`, `Emergent Power Inc` and `Emerging Power Inc.`, `Andrew Marsh` and `Andrew J. Marsh`.

Consolidation proposes the merges and a person confirms each one. No model is involved and nothing merges on
its own. That rule is deliberate: a wrong merge of two parties is a wrong fact about who owes whom, and the
record of it has to carry a person's decision.

## How candidates are found

`POST /s/consolidation/candidates` (members only, read only) returns four lists.

- Companies: records whose name key is identical or nearly identical. The key lowercases, strips diacritics,
  punctuation, legal forms (Inc, LLC, L.L.C., Ltd, GmbH, National Association and so on) and jurisdiction
  descriptors ("a New York corporation"), and reads `U.S.` as `us`. Nearly identical means Jaro-Winkler at or
  above 0.93 with the same first letter, at least six characters, and never two members of a numbered series
  (`Campus Associates XI` and `XII` stay apart; so do `Generate Lending` and `Generate PPL SPV I`).
- People: records with the same family name and first given name once initials and honorifics are dropped
  (`W. Mark Schmitz` keys as `schmitz|mark`).
- Companies that are people: a Company whose name reads as a person (two or three capitalised words, no legal
  form, no connective) and matches a Person record. The first sweep created these before people were handled.
- Not counterparties: Companies whose name is a role or a blank (`Investor`, `Optionee`), a phrase from a clause
  (`Grantee and the Company`), or a bare abbreviation with no domain (`GEMG`).

Only clusters that touch at least one contract are returned; Twenty's own duplicate detection covers the rest.
Each record comes with its contracts and with the names the documents used for that party, read from the
PARTY facts of those contracts, so the person can see the evidence without opening anything.

The suggested survivor is the record with the most contracts, then one with a domain, then the oldest. The
person can pick another.

## What a merge does

`POST /s/consolidation/merge` takes `kind` (`company`, `person`, `company-is-person`, `placeholder`),
`winnerId` and `loserIds` (at most 20).

1. Twenty's roles decide. The caller must be allowed to update the winner and every loser; the route checks
   that with an empty update in the caller's own context before it does anything. A function's caller context is
   the caller's rights intersected with the app role, so the app role carries update and soft delete on Company
   and Person for this route's sake. No function uses them on its own initiative, and the role still cannot
   destroy anything: a trashed record can be restored.
2. Contracts are repointed as the app in one write: `counterpartyId` or `counterpartyContactId` to the winner,
   both cleared and the contact set for a company that is a person, the counterparty cleared for a placeholder.
3. People attached to a losing company move to the winner, in the caller's context.
4. The losers go to Twenty's trash, in the caller's context, so a member whose role cannot delete companies gets
   a merge that repoints and says in its response that the losers were left in place.
5. One `COUNTERPARTY_MERGED` event per affected contract records who merged what, the values before and after,
   and whether the losers were trashed.

Tested on the dev workspace with the exact duplicate `SILICON VALLEY BANK`: two contracts repointed, the loser
trashed, two events signed by the member who confirmed.

The Counterparties page (Contracts folder) shows the four lists, lets the person choose the survivor, states in
one sentence what the merge will do, and asks for a confirmation click. Every action is one cluster at a time.

## Limits

- Names only. Two legal entities with the same core name (a parent and a subsidiary named alike) will be
  proposed; the evidence lines are there so the person can decline.
- Spelling variants beyond a transposition are not caught (`Wal-Mart Stores, Inc` and `Walmart Inc` stay apart,
  which is also historically correct). Thisness is the intended engine for a later version; it replaces
  `name-key.util.ts` without touching the routes or the page.
- Twenty serves at most 200 rows per query; the candidates route walks the cursor over every list, which is a
  dozen or so calls on a workspace of a few hundred companies and a thousand people.
