# Eval: model clause labels and parties, 6 December 2026

The first live run of the subject-and-type pass and the party resolution, read against the text. Model: the
OpenAI model configured in the dev workspace. Data: the 17 versions and 948 clauses the repository-wide
labelling run had reached when the sample was drawn, all Plug Power EDGAR exhibits.

## Method

Two parts. Automatic checks over all 948 labelled clauses (subject shape, spelling variants, type moves,
agreement between clauses that share a heading). Then a stratified sample of 52 clauses, read with 380
characters of text each and graded by hand as correct, acceptable (defensible, a lawyer might pick another
label) or wrong: 20 clauses whose type the model moved off Other, 12 top-level clauses still Other, 10
unheaded sub-clauses, 10 rule-typed clauses with a model subject. Parties: all 17 versions, model output
beside the opening text and the migrated counterparty field.

## Results

**Types moved off Other (20 graded).** 18 correct, 2 acceptable, 0 wrong. The acceptable two: a sanctions
representation fragment typed Warranties (it is a representation, so defensible) and a "pay proceeds letter"
closing deliverable typed Payment (weak; it is a closing condition). Across all 948 clauses the model moved
273 types off Other, mostly to Warranties (89), Payment (38), Definitions (27), Schedule (25) and Assignment
(22). Other fell from 71 percent to 43 percent of clauses on these versions.

**Subjects (52 graded).** 51 sensible, 1 weak. Mean 2.1 words, none empty, 4 over four words. Examples the
rules could never have produced: Earnout payment, Title insurance, Liquidated damages, Certificate
replacement, Property survey, Tax allocation, Deposit release, Entity status and authority. Two faults in the
population rather than the sample: 10 singular/plural spelling pairs ("Purchase option" and "Purchase
options"), and drift between documents for the same heading, 49 of 82 repeated headings carry more than one
subject ("Closing" gives Closing, Closing date, Purchase and sale). Free text drifts; that is the cost of it.

**Rules, seen through the sample.** One wrong rule label: "Attorneys' Fees" typed Pricing by the fees rule.

**Parties (17 versions).** 13 resolved by the model, all with the right signatories and roles, including a
standby equity purchase letter (YA II PN, Ltd. as investor), a loan guarantee with four parties and the
Department of Energy as guarantor, a securities purchase with an individual purchaser, and the three-seller
purchase and sale family. The migrated counterparty field was blank on 5 of those 13 and the model filled
the gap each time. Faults: 4 versions still carried rule-based parties, not because the model failed but because they were
re-cut before the party call existed and the run had not reached them; two of them (warrants) open with a
securities legend, which the opening logic would have shown the model instead of the preamble; one letter from the Department of Energy listed the collateral agent and
the guarantor but not the addressee borrower, and gave the guarantor a wrong alias; one loan guarantee
returned "Additional Project Companies party hereto from time to time", a class, as a party.

## Fixes made from this eval

- The opening shown to the model now continues past the front matter until the budget is spent, so a legend
  or cover page at the top no longer hides the preamble.
- The party prompt excludes classes of unnamed persons, copied recipients, escrow and title agents, and says
  what the parties of a letter agreement are.
- The subject prompt makes a real heading the subject, in sentence case and singular, and composes a subject
  only when the heading is missing or is not a subject. This removes most of the between-document drift and
  the plural pairs at the cost of some descriptive subjects on vague headings.
- Attorneys' fees type as Disputes, not Pricing.
- Re-running the warrant after the first fixes showed a regression: the model dropped the holder, because the
  prompt defined a party as one who signs and a warrant is signed by the issuer alone. A party is now "a party
  to the instrument": a signatory, or the named holder, grantee, beneficiary or addressee of a unilateral
  instrument. The holder came back with the right role.
- The model also sees the signature block, so it knows who countersigned. On the Department of Energy
  termination letter it still returns the sender and the collateral agent who acknowledged, not the borrower
  the notice is addressed to; whether the notified party is a party to a notice is a judgment call, left as is.

Versions labelled before these fixes keep their labels; re-running `infra/label-clauses.mjs` relabels.

## What this eval does not show

One model, one run, one company's paper. No inter-rater check: the grader is the author of the prompts.
No measurement of recall on parties the model omitted silently. The attorneys' fees finding suggests more
rule faults of that shape exist; a pass over the 23 heading rules against the subjects the model wrote would
find them.

## Reproducing the sample

The rows graded here were pulled from the dev workspace by hand on the day. `node infra/eval-sample.mjs labels --n 52 --seed 7` draws a seeded sample of the same size from a workspace in the same state, as a markdown table, so the grading can be repeated or disputed. The repository has moved on since (rules re-typed, long documents re-run), so counts and a few rows differ; the method does not.

