# Eval: values the app wrote on its own, 6 December 2026

After auto-accept was turned on, the app had written 136 values into contract fields: 59 counterparties, 23
values, 20 types, 17 governing laws, 10 end dates, 7 notice periods. 116 were verified against the facts in
their cited clause, 18 were types (not checkable), 2 were unverified types from before the rule existed.

## Method

Automatic checks over all 136: does the value appear in the quote (115 yes, 1 no, 20 not applicable), was any
contract field written twice (none). Then a stratified sample of 44 read against the cited clause and graded
correct, acceptable or wrong: 10 counterparties, 10 types, 6 governing laws, 6 notice periods, 6 end dates, 6
values.

## Results

| Field | Graded | Correct | Wrong | What went wrong |
| --- | --- | --- | --- | --- |
| Counterparty | 10 | 10 | 0 | |
| Type | 10 | 10 | 0 | |
| Governing law | 6 | 6 | 0 | |
| Notice period | 6 | 5 | 1 | a lender's right to revoke a waiver on 20 days' notice, read as the contract's notice period |
| End date | 6 | 3 | 3 | an extended outside closing date (twice) and an extended due-diligence period, read as the contract's end |
| Value | 6 | 4 | 2 | a facility sub-limit, and a share's par value of USD 0.01 |

38 of 44, 86 percent. The errors are not misreadings: every wrong value is in the text, in the cited clause,
and the cross-check found it there. They are errors of meaning. "A date in this clause" is not "the date the
agreement ends", and "an amount in this clause" is not "the contract's value". The cross-check cannot tell the
difference, and the confidence did not separate them either: the five wrong end dates and values carried 0.8
to 0.99.

Two patterns carry the errors. All three wrong end dates came from amendments, whose dates are extensions of
interim deadlines; so did the incremental loan amount that was right only by luck. And the two wrong values
were a cap and a par value, amounts a contract mentions but is not for.

## Changes made

- The digest prompt now says what the two fields mean: an end date is when the agreement itself expires, never
  a closing, outside, due-diligence, option or payment date; a value is the total consideration or stated
  contract value, never a sub-limit, cap, per-unit price, par value, fee rate or deposit.
- The auto-accept rule no longer fills an end date or a value from an amendment or a scoped engagement, and
  never a value under 1,000. Those proposals stay open for a person. The rule lives in one function used by the
  digest, the sweep and the revert.
- The revert route now covers every field the rule refuses, not only counterparties. Run after the change, it
  reopened the end dates and values from amendments and the tiny values, and put the fields back to empty.

## What this does not settle

The 20-day notice error has no rule yet: notice periods for other rights (revoking a waiver, electing an option)
look like termination notice in a clause and read as such. A person still has to look at notice periods on
anything that is not a plain term-and-termination clause. The grader is the author of the prompts; one model,
one company's paper.

## Proposed obligations, same day

The repository run proposed 4,491 obligations across 243 contracts, a median of 16 per contract, 40 at the
90th percentile and 83 at most. By kind: 1,640 covenants and standards (Other), 1,054 payments, 931
deliverables, 812 reporting duties, 54 notices. 106 carried an absolute due date, 232 a recurrence.

A stratified sample of 32 (8 payments, 6 reporting, 6 deliverables, 4 notices, 8 other) read against the cited
clause: every one is a faithful reading with the right obligor and the clause it says, none invented. The
question is not accuracy but worth: 8 of the 32 are not things an operations team would track, an option to pay
patent maintenance fees, a plan administrator's duty to evidence awards, who appoints an arbitrator, a general
duty to obey insider-trading law. Six of those eight are in Other, and one notice is a right of first offer
letter miscast as a renewal notice.

Changes: the prompt now names the categories to leave out (dispute mechanics, plan administration,
acknowledgements, general compliance) unless a specific act, figure or date is required. The Obligations tab
groups proposals by kind with payments, notices and reporting open and covenants folded, and offers Accept all
and Dismiss all per group, so a contract with forty proposals is a minute's work rather than forty clicks. The
4,491 already proposed were made with the earlier prompt; the folded Other group is where their noise sits.

## Reproducing the sample

The rows graded here were pulled from the dev workspace by hand on the day. `node infra/eval-sample.mjs auto --n 44 --seed 23` and `node infra/eval-sample.mjs obligations --n 32 --seed 23` draws a seeded sample of the same size from a workspace in the same state, as a markdown table, so the grading can be repeated or disputed. The repository has moved on since (rules re-typed, long documents re-run), so counts and a few rows differ; the method does not.

