# The clause layer

Structure on ingestion. Every stored .docx version, and every PDF with a text layer, is segmented into clauses,
deterministically, from the document's own numbering and headings, and the facts those clauses state (parties, dates, amounts, durations,
defined terms, governing law) are read out and anchored to them. Clauses and facts are Twenty records, so they inherit permissions, search, views and the API, and
they are exposed to agents as tools. Embeddings come later, on top, in a sidecar; this layer does not need
them (`docs/spike-vectors-in-twenty.md` says why they cannot live inside Twenty).

## Why

| Consumer | What it gets |
| --- | --- |
| Extraction | reads the Term clause for the term and the Governing Law clause for the law, cites the clause |
| Migration | parties, dates, type and counterparty from the document itself, with provenance |
| Redlining | clause-level differences between versions |
| Clause library | deviation checks compare a document clause with a library clause |
| Search | full-text search per clause, out of the box, because clause text is a searchable field |
| Agents (MCP) | `find_clauses`, `get_clause`, `find_entities`, permission-scoped by the calling member |

## Objects

**Document Clause** (app-written, immutable like the version it belongs to): version, contract, ordinal,
level, clause path (`12.3`), heading, number, text, character start and end in the version's plain text,
SHA-256 of the text, subject (open vocabulary, a few words naming what the clause regulates, with its source:
heading, model or inherited from the parent), clause type (a fixed canonical list: definitions, term, termination, payment, pricing,
confidentiality, intellectual property, indemnity, limitation of liability, warranties, governing law,
disputes, notices, assignment, force majeure, insurance, data protection, non-compete, parties, recitals,
signatures, schedule, other), and how the type was assigned (rules or model).

**Document fact** (API name `documentEntity`, app-written): version, contract, clause, fact type (party, defined term, date, amount,
duration, governing law, place, person, email, address), the raw value, a normalised value (ISO date,
`GBP 125000`, days), a role or term name, character start and end, confidence, and source (rules or model).

## Segmentation

1. Read `word/document.xml` paragraph by paragraph, in order: text, paragraph style, numbering level.
2. A paragraph opens a clause when it carries a heading style, a numbering definition, or a textual number
   at its start (`1.`, `1.1`, `(a)`, `Article 5`, `SECTION 3`), or when it is a short bold or all-caps line.
3. Nesting follows the number depth; body paragraphs attach to the open clause.
4. Coverage is the share of the document's words that landed in a clause. Page furniture (exhibit headers,
   page numbers, "signature page follows") is left out on purpose and counts against it, so a clean document
   scores a little under 1. A document with no structure at all is cut into blocks of about 1,500 characters
   instead, so nothing is silently lost, and the version records that it fell back. Coverage and the clause
   count are stored on the version.
5. Two labels per clause. The **type** is closed (the list above) and comes from heading and first-sentence
   rules; it is what charts, filters and playbook comparisons key on. The **subject** is open: a few words
   naming what the clause regulates ("Audit rights", "Negative covenants", "Multi-year budget"). At cut time
   the subject comes from the heading when the heading is a real subject (party names, exhibit labels and
   furniture are refused) and unheaded sub-clauses inherit their parent's. With `AI_PROVIDER=anthropic` or `openai` (the latter with
   `AI_BASE_URL`, which also takes an Azure OpenAI deployment root) a model
   pass runs after indexing (`src/clauses/type-version-clauses.service.ts`, also `POST /s/clauses/type`): top-level
   and headed clauses first, then the longest sub-clauses, up to 240 per version, in batches of 40 with id,
   path, heading and a 700-character excerpt. The model names a subject for every clause it sees and picks the
   closest type or OTHER. Subjects are written as `subjectSource = MODEL`; a type only changes when the rules
   left Other and the model is at least 0.6 confident, recorded as `typeSource = MODEL`. A model outage never
   fails indexing. The prompt is `LABELS_PROMPT` in `src/prompts/labels.prompt.ts`; every prompt carries an id and a version that are written on each MODEL_CALL event. Run live against an
   OpenAI model on 2026-12-06: on the Master Lease it named 64 subjects and moved 11 types off Other, all
   defensible; parties resolved correctly on a lease, an LLC interest purchase and a 1999 letter agreement.

   A repository cut before a model was configured is labelled afterwards with `POST /s/clauses/label-backfill`
   (cursor, a few versions per call) or `node infra/label-clauses.mjs`.

   Why two fields rather than one open label: 77 percent of top-level clauses in the Plug Power repository are
   Other because the paper (government awards, credit agreements, JV budgets, equity plans) is wider than a
   commercial taxonomy, and the subject is what describes them; but open labels drift ("Insurance",
   "Insurance requirements"), and a filter or a playbook check needs a stable key. Recurring subjects among the
   Others are the evidence for growing the closed list.

Typewriter text (pre-2001 EDGAR filings arrive as one pre-formatted block per page, hard-wrapped) is first split on
blank lines with wrapped lines joined back, so its numbering reads like any other document. Scanned exhibits carry
OCR text without structure; they segment into blocks and say so in their coverage.

When a rule improves, `POST /s/facts/refresh` (one version, or a cursor walk; `node infra/refresh-facts.mjs`)
re-reads the rule facts from the stored clauses without re-cutting and without a model, keeps model-resolved
parties, and re-checks the open proposals of each version against the new facts.

`src/clauses/__tests__/clause-harness.spec.ts` runs the segmenter over a folder of .docx (set `CLAUSE_HARNESS_DIR`)
and writes a per-file report: clause counts, coverage, fallback, parties found, share typed Other. Judge every
segmenter change on real paper with it before re-cutting a repository.

PDFs go through the same segmenter. `paragraphs-from-pdf-pages.util.ts` rebuilds paragraphs from the text layer
(lines from baselines, running headers and footers dropped, a break where the gap widens or the indent changes, a
clause number opening a paragraph only after a finished line, hyphenated line ends joined, control characters
removed). `src/clauses/__tests__/pdf-harness.spec.ts` (set `PDF_HARNESS_DIR` to a folder of `<name>.pdf` and
`<name>.docx` pairs) compares each PDF cut with the Word cut of the same document. On the 22 sample filings printed
both ways (15 December): words within 1% on all 22, clause numbers in agreement at a median of 0.995. Where they
differ, the PDF cut is usually the finer one (lettered sub-clauses the Word conversion ran together). A PDF with no
text layer is a scan: it gets a count of zero and the reason `no text layer (a scan needs OCR)`.

## Facts

The object is labelled Document fact in the product; its API name stays `documentEntity`. "Entity" is the
machine-learning word for a thing a model picked out of text and means nothing to a lawyer; a party, a date or a
defined term is a fact the document states.

With a model configured, the parties come from a model read of the opening (`src/clauses/resolve-parties-with-model.util.ts`,
`POST /s/parties/resolve`, and after indexing): canonical legal name, the role the document itself gives the party,
every surface form (kept in `aliases`), and whether the party signs. Signatories replace the rule-based parties;
referenced persons and bodies are not written. Everything else is rules: parties and their short names from the preamble and the signature block, defined
terms from `(the "Term")` and `("Term")`, dates, amounts with currency, durations in days, months and years,
governing law, emails. Every entity points at its clause and its offsets. Consolidation across the
repository is a later step and is identity resolution, not model judgement.

## Surfaces

- Automatic on every stored .docx or PDF version (for a version that came in through a migration, the automatic run
  stops at clauses and rule facts; the migration's own read runs the model steps, paced, after asking); `POST /s/clauses/index` (`{documentVersionId, force?}`) to run or re-run
  one; `POST /s/clauses/backfill` (`{limit?, force?, after?}`) walks versions without clauses a few at a time and,
  with `force`, re-cuts everything in creation order using the returned `cursor`.
- Tools for agents: `find_clauses` (text query, optional contract, clause type, limit), `get_clause`,
  `find_entities` (type, value, contract), `diff_clauses` (two version ids). Each result carries contract,
  version, clause path, offsets and the text, so an answer can cite it.
- The Metrics page has a clause-layer row: clauses, share of versions cut, average coverage, facts, and
  breakdowns by clause type, by typing source (rules or model) and by entity type.
- The Review tab names the clause each proposal was read from, next to the quote.
- A Clauses tab on the contract: the latest version's clauses with their types, searchable, with the
  facts read from each, named by kind ("2 parties · 6 defined terms · 1 date").
- Clause changes on the Versions tab: pick two versions and see which clauses were added, removed, changed
  (with the edited words marked, long unchanged stretches folded), renumbered or unchanged. Computed in the
  browser from the stored clauses by `src/clauses/diff-clauses.util.ts`: clauses are matched by path and heading,
  then by heading alone (renumbering), then by text similarity; paths that repeat because an exhibit restarts
  its numbering only match when the texts also look alike. `POST /s/clauses/diff` gives agents the same answer.
- Extraction reads clauses when they exist and cites the clause on each proposal.

## Summaries, digest and metadata

Two more things ride on the model passes.

**Clause summaries.** The labelling prompt returns a fourth field, one plain sentence per clause on what it does,
stored on Document Clause and shown as the row's second line on the Clauses tab (the first 160 characters of raw
text otherwise). The excerpt the model sees is 1,200 characters; a summary of a longer clause can miss a proviso.

**Contract digest.** One call per version after labelling (`src/clauses/digest-version-with-model.util.ts`,
`POST /s/contracts/digest`, and in the index hook and the label backfill). The model sees the resolved parties,
our own entities, and each clause's path, heading, subject, summary and the facts the rules read from it, never
the whole text. It returns the document's intent (primary contract, amendment, scoped engagement, unilateral,
other), a four-to-six-sentence digest in which every sentence ends with the clause paths it rests on, and the
contract fields the document supports. Sentences without a citation to an existing clause are dropped and
counted. The digest is stored on the contract and shown on the Review tab with the citations as chips, and in
the Fields panel.

**Metadata proposals.** Title, type, counterparty, effective date, end date, notice period, auto-renew, governing
law and value, each as an Extraction Proposal citing the clause, with a cross-check against the facts the rules
read from that clause: Verified, Unverified or Not checked (titles, types and booleans cannot be checked that
way). The counterparty is chosen by elimination from the resolved parties against the `OUR_ENTITIES` setting,
not by the model. For an amendment only the fields the amendment changes are proposed. Nothing is written to a
contract field without acceptance, except under `AUTO_ACCEPT_PROPOSALS=true`: a verified proposal above
`AUTO_ACCEPT_MIN_CONFIDENCE` into an empty field is applied by the app, marked auto-accepted, and recorded in the
audit log with the app as actor. It never overwrites, with one agreed exception: a contract type proposed with at least 0.9 confidence may replace
Other, because a type can never be verified by the rules and Other is the field's own way of saying empty. A title is
never auto-accepted.
`POST /s/proposals/auto-accept` applies the same rule to proposals that were already open when the setting was
turned on. Two guards sit in front of any counterparty write: a placeholder from a blank form ("[Dealer]",
"____", "Optionee") is never a party, and a natural person is never written as a Company: an employee or an option holder is placed as the
counterparty contact (matched or created as a Person) instead. Placeholders stay as open proposals. The first sweep on 2026-12-06 ran before these guards and
wrote 39 such counterparties; `POST /s/proposals/revert-auto` cleared them, reopened the proposals and listed
the orphaned companies, which were then deleted. The app's role may create a Company but not remove one.

Dry run on 2026-12-06, three document kinds: the Master Lease (primary contract; title, counterparty, governing
law, notice period, auto-renew proposed, the first three verified), the First Amendment to a purchase and sale
agreement (amendment; a correct digest of what it changes and no field proposals, as intended), and a 1999
letter amending an employment agreement (amendment; type, counterparty, salary and effective date proposed).
Faults found and fixed on the way: citations after the full stop were being split from their sentence,
"U.S." was ending a sentence, repeated clause paths picked the wrong clause for the cross-check, "governed by,
the laws of" and "the 14th day of January, 1999" escaped the rules.

## Obligations from the clauses

One call per version (`src/clauses/propose-obligations-with-model.util.ts`, `POST /s/obligations/propose`, and
the label backfill with `obligations: true` or `infra/label-clauses.mjs --obligations`). The model sees the
parties with their roles and each clause's path, heading, subject, summary and a 500-character excerpt, minus
definitions, recitals, parties and signatures, and returns the duties a team would track: who must do what, to
whom, the kind (payment, deliverable, reporting, renewal notice, other), when it falls due in the document's
words, an absolute date when one is stated, recurrence, whether it is mutual, and a confidence. Each is written
as an Obligation record with `proposed = true`, `source = MODEL`, the obligor, the trigger and the clause it came
from, never twice for the same clause and duty. The Obligations tab lists them under "Read from the document"
with Accept (it becomes a live obligation) and Dismiss (cancelled); `POST /s/obligations/decide` does the same
and records the decision. The daily renewal sweep ignores proposed obligations.

Dry run on the Master Lease on 2026-12-06: 29 proposals, every one a real duty with the right obligor, from
rent and late charges through insurance, lien covenants, quarterly and annual financial statements, to the
end-of-term notice. The Review tab's extraction eval found no obligation-specific faults yet; the eval method
should be repeated on a sample once the repository run completes.

## Status (2026-12-06, end of day)

Everything above is built, applied to the dev workspace and run over the Plug Power repository: 256 versions cut
and labelled, 255 digested, 256 values auto-filled, 633 proposals open for review, 4,559 proposed obligations
across 243 contracts. Evals are in `eval-clause-labels-2026-12-06.md` and `eval-auto-accept-2026-12-06.md`.

Hardening pass, same day:

- The heading rules were audited against the subjects the model wrote. The SEC redaction legend is now page
  furniture rather than a confidentiality clause; the Warrant as a security, term loans, brokers' fees, exercise
  prices, undisclosed liabilities, compliance with law and jurisdiction no longer match the clause they only
  share a word with. `POST /s/facts/refresh` re-runs the rules on rule-typed clauses (one write per new type) and
  re-typed 1,905 clauses across the repository; a type the model set is left alone.
- Label batches that outrun the outbound timeout split in two and retry before giving up.
- Every model call leaves a `MODEL_CALL` event on the contract's audit chain: purpose, provider, model, latency,
  prompt and reply size, and the tokens the provider counted. Metrics has a Model activity tab reading them
  (calls, failures, median and 95th percentile latency, tokens, by purpose) beside the list of fields the app
  filled on its own, each with its clause and confidence.
- Twenty returns at most 200 rows per query whatever `first` asks for. Thirty-five versions have more than 200
  clauses, so the typing, parties, digest, obligations and facts-refresh passes had seen only their first 200.
  Every per-version and per-contract list now walks the cursor (`src/utils/page-all.util.ts`), and those
  versions were run again.
- Counterparty consolidation shipped as its own page; see `consolidation.md`.
- The clause count is the marker of a finished index: it is written last, so a run that died between writing
  rows and writing the count leaves rows without a count, and the next index call clears and re-cuts that version
  instead of skipping it. Versions that are neither .docx nor PDF, and scans, get a count of zero, so the backfill, which walks versions
  with no count, drains on a mixed repository.

Known limits:

- Search is a conjunction of `ilike` patterns, not a ranking. The filter API in this Twenty version rejects the
  `search` operand on `searchVector`, and the generated client does not expose the global `search` query.
  Upstream ask #6.
- The app's own budget is 500 requests a minute. Repository-wide scripts pace themselves and retry; a model pass
  started by hand while one runs will see 500s from the rate limiter.
- One version, `Limited Liability Agreement`, times out at the model and has no digest.
- Scanned exhibits segment into blocks (`fallback: true`) with coverage reported.

## Not yet

Embeddings and semantic search (sidecar). Thisness behind consolidation. Clause-library deviation checks.
