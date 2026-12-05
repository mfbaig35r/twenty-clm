# Demo data

Two seeds, used together.

## Synthetic pipeline: `infra/seed-demo.mjs`

Twelve invented contracts across every stage, with versions, approvals, a template and routing rules, so the
overview, the Kanban and the renewal journey have something to show. Idempotent by name.

```sh
node infra/seed-demo.mjs
```

## Real repository: `infra/seed-edgar.mjs`

A public company's actual material contracts, as filed with the SEC, loaded as the workspace's migrated
repository. It makes the search, the audit log, the extraction review and the metrics page look like a real
legal team's, because the documents are real: supply agreements, leases, licences, collaboration agreements,
with redactions where the company redacted.

The documents come from the `edgar-contracts-kit` downloader, which is a separate folder. The SEC requires
every automated request to identify a person, so the download runs under your own name and email, not from
this repository:

```sh
cd ~/Projects/edgar-contracts-kit
export SEC_USER_AGENT="Your Name you@example.com"
python3 scripts/download_edgar_contracts.py PLUG --list      # counts only; read the descriptions first
python3 scripts/download_edgar_contracts.py PLUG             # into scripts/plug_contracts/
```

Then, back here, with `pandoc` on the path:

```sh
node infra/seed-edgar.mjs --source ~/Projects/edgar-contracts-kit/scripts/plug_contracts --self "Plug Power" --since 2018 --limit 80 --dry-run
node infra/seed-edgar.mjs --source ~/Projects/edgar-contracts-kit/scripts/plug_contracts --self "Plug Power" --since 2018 --limit 80
```

For each exhibit, newest first, the seed:

- converts the `.htm` or `.txt` exhibit to `.docx` with pandoc, so the browser editor, the Word add-in,
  search and the counterparty export all work on it;
- names the contract from EDGAR's description, or from the document's own heading when the description is
  only an exhibit number;
- reads the other party out of "by and between A and B" and creates it as a Company when the workspace
  does not have it; what it cannot read is left empty for legal to fill;
- guesses the type from the words (supply and services agreements as Vendor, leases, licences, master and
  collaboration agreements as MSA, and so on);
- sets the effective date to the filing date and the status to Active for the last three years, Expired
  before that;
- keeps the provenance in the summary: form, accession, exhibit, filing date and the SEC URL;
- stores the executed copy as version 1, source Signed, surface Migration;
- runs the configured extraction provider on it, so the Review tab has proposals to accept or reject.

Executive pay exhibits (employment, options, severance, and the rest of the kit's `PAY` pattern) are left
out unless you pass `--include-pay`. `--dry-run` prints what would be loaded, with the parsed counterparty
and type, so the parse can be judged on the real register before anything is written. Re-running skips
exhibits already loaded, matched by accession and exhibit number in the summary.

`--self` is the name of the company whose repository this is; it is used to pick the other party out of each
agreement. The workspace itself stays whatever it is called; rename it under Settings > General if the demo
should read as that company.

## What this does and does not claim

The documents, parties, dates and titles are real public filings. The lifecycle around them (the status
split, the extraction proposals, anything the synthetic seed adds) is staged. Say so in a demo.

## Result on Plug Power, 5 December 2026

The download found 263 exhibits (256 unique) across 536 of Plug Power's 2,303 filings, 32 MB. From 2012
onward, 71 are business contracts; the seed loaded all of them in two runs (Twenty's application rate limit,
500 calls a minute, interrupted the first; the seed now waits it out and resumes).

| | |
| --- | --- |
| Contracts loaded | 71, every one with its executed copy as a .docx version and searchable text |
| Counterparties read | 44 (Walmart, Amazon, Wells Fargo Equipment Finance, NY Green Bank, Generate Lending, Silicon Valley Bank, Stream US Data Centers, Campus Associates, Morgan Stanley, Axane, Emergent Power, and others) |
| Left for legal to fill | 27, mostly securities purchase and registration rights agreements whose other party is "the investors listed on Schedule A" |
| Types | 54 Other (financing paper dominates a growth company's exhibits), 9 leases, 4 MSA, 2 vendor, 2 licence |
| Status | 18 Active (filed in the last three years), 53 Expired |
| Extraction proposals | 21 from the built-in provider; the Walmart licence's proposal corrects the effective date from the filing date to the date in the text |

Executive pay exhibits were excluded: Plug Power's register is roughly one fifth employment and equity paper.

The remaining weak spots are honest ones. Titles for scanned exhibits come from OCR and can read oddly;
the type guess calls every financing document Other because the model has no Financing type; and a few
amendments are titled "Amendment" or "Second Amendment" because that is all the document says at the top.
