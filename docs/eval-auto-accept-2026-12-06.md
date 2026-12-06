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
