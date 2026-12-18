# clm-migrate

Imports a shared drive into Twenty CLM and accounts for every file it finds. Each file becomes a Migration Item
in the workspace with an outcome: created (a new contract and a version of unknown origin), a duplicate of a file
already stored or found earlier in the run (linked, not stored again), skipped with its reason, or failed with its
error. The run's counts and its reconciliation report are computed by the app from those items, so files in equal
files accounted for, by name.

## Use

```sh
yarn install
yarn dev plan /path/to/drive              # read-only: what would be imported, skipped, duplicated
TWENTY_URL=https://crm.example.com TWENTY_API_KEY=... \
  yarn dev run /path/to/drive --name "Legal drive, December"
```

- `plan` sends nothing. It fingerprints every file, checks each PDF for a text layer (a scan is imported as it is,
  and nothing is read from it until OCR), and lists what would be skipped and why.
- `run` prints the plan and the target workspace and asks before importing (`--yes` skips the question). It needs
  an administrator's API key; the workspace must allow API keys on routes (`ROUTES_ACCEPT_API_KEYS=true`).
- Ctrl-C stops after the current file and closes the run as Interrupted. `--resume <runId>` picks it up: files
  already settled are left alone, failures are tried again. `--limit <n>` stops after n files, for a trial.
- `--pace <seconds>` (default 3) waits after each new contract, so the import stays inside the app's budget of
  500 requests a minute. A 429, or a 5xx that does not name a permanent cause, waits a minute and retries twice.
- `read <runId>` reads what a run created, two files per call by default (`--per-call`): clauses and facts, and
  with a model configured in the workspace, clause labels, parties, digest, field proposals and obligations. It says
  first how many files wait and whether a model will be used (that spends tokens on the workspace's key), and asks.
  Each file's state lands on its item: read, clauses only (no model), needs OCR (a scan) or failed, with a note.
  `--retry-failed` reads failures again; `--reread` reads again, with the model, files read before one was set up.
- `group <runId>` offers what a person should decide about a run's files, one at a time. Merges: files whose text
  is nearly the same (five-word shingles, Jaccard at least 0.8), with the copy that reads as executed suggested (a
  conformed /s/ signature, words of execution, a PDF; against it a draft marking or blank signature lines). A merge
  makes them one contract, drafts as earlier versions and the executed copy as the latest, marked Signed; the
  emptied contracts go to the trash. Links: amendments and statements of work, under the agreement their opening
  names, found by title and date. `--accept-suggested` applies only merges with an executed copy and title-and-date
  links, without asking; everything else waits for a person.
- `report <runId>` prints a run's reconciliation report; `run` also writes it to `migration-report-<runId>.md`.

Without a model, `read` still proposes what the rules can read from the clauses: the effective date the opening
gives the agreement (never the date of another agreement it names), the governing law, and, once the workspace's
own legal entities are set, the counterparty. With or without a model it suggests a status from the latest
version: Draft when marked as one, Expired when the end date has passed, Active when signed (a conformed /s/
signature, an Execution Version marking, or the version stored as the signed copy). All of these are proposals,
for empty fields only; a migrated contract has no type or status until one is accepted. `POST
/s/migration/runs/propose` adds them to a run read before they existed.

Importing never calls a model. A new version is cut into clauses as soon as it is stored, but for a migrated file
that automatic run stops at the clauses; the model steps wait for `read`, which is paced and asks first.

Only Word documents (.docx) and PDFs are imported: they are what the clause layer reads. Old Word files (.doc),
RTF and the like are skipped with a note to save them as .docx or PDF. Migrated contracts have no status, and
their versions have the source "Not known": whether a file is the executed copy or a draft is decided later, not
guessed from its folder.

## Scans

A PDF with no text layer is imported as it is and reads as needing OCR. `ocr <runId>` reads the run's scans on
the machine running the tool (pdftoppm renders each page at 300 dpi, tesseract reads it; `--lang` for another
language) from their stored copies, and sends the text back. The stored file is not changed: the text becomes the
version's extracted text, marked Text from OCR, its clauses and facts are cut from it, and the file waits to be
read again (`read`), whose note says the text came from OCR. Needs `brew install poppler tesseract` (Linux:
`apt install poppler-utils tesseract-ocr`); the tool says so when they are missing. On 17 December a scanned
filing on the test instance came back as 8 clauses, its definitions numbered as in the original, in about four
seconds.

## An export from another CLM

An export is a spreadsheet of contracts (saved as CSV) and a folder of their files.

```sh
yarn dev plan /path/to/files --export contracts.csv            # proposes a mapping, writes contracts.csv.mapping.json
yarn dev run /path/to/files --export contracts.csv --mapping contracts.csv.mapping.json --name "Old CLM"
```

`plan` proposes which column fills which field from the header names (id, name, counterparty, type, status,
effective and end dates, value and currency, notice period, auto-renew, governing law, the file) and writes the
mapping for a person to check and edit; `run` will not start without one. Values are set on the contract as the
export recorded them (it is a system of record): dates as exports write them (ISO, US month-first, written out,
Excel serial days), amounts with their currency, notice periods in days, weeks or months, yes or no, types and
statuses mapped to ours. A value that cannot be read is left out and named in the contract's summary and on the
row's item; columns with no field are kept in the summary as written. A row's counterparty becomes the company of
that name (the one there is, or a new one; with several of that name, none is set and the row says so). A row's
file is found by its path, or by its name when only one file has it; a row whose file is already stored is a
duplicate. Files no row names are imported as files. Every row and every loose file is a Migration Item.

`node infra/make-clm-export.mjs <out> [--stored <pdf>]` builds a test export with `expected-export.json`. On 17
December, against the test instance: 8 rows created (one with its file missing, one with no file, one with six
values it could not read, each named), one row whose file was already stored recorded as a duplicate, the loose
Word file imported and two junk files skipped; values, counterparties and summaries as the export said.

## Reviewing a run in Twenty

A Migration run's page has three tabs besides its fields. Files lists every file the run found with its outcome
and reading state, opening on what needs attention (failures, scans waiting for OCR). Copies offers the same
merges and links as `group`, one confirmed decision at a time. Values shows what the model read from the run's
documents, field by field: a person checks a fixed sample of twenty (the same twenty on every load, never values
accepted automatically); once ten of it, or all of a smaller sample, are decided and nine in ten were right, the
rest of that field can be accepted in one go, but only values found in their clause at 90% confidence or more.
The sample's result and the count accepted after it are written to the run's review log, and each acceptance is
the ordinary decision with its audit event. All of it is for administrators.

## Testing against a realistic drive

`node infra/make-drive-dump.mjs <out> [--stored <pdf>]` builds a drive from the public EDGAR samples (nested
folders, Word and PDF copies, exact duplicates, a scan, a damaged and an empty PDF, system files, an old .doc,
spreadsheets and images) with `expected.json`, the outcome each file should get. Run it against the test instance
(:2021), never dev. On 16 December: 35 files, 23 created, 3 duplicates (one of them a file already stored), 9
skipped, every item matching `expected.json`; a second run of the same drive found 26 duplicates and created
nothing; a run stopped after 3 of 6 files resumed and finished with 6, none twice. The dump also holds one
agreement's family (`expected-groups.json`): on 17 December `group --accept-suggested` merged the signed MSA with its
Word draft (two versions, the PDF latest and Signed, the draft's contract in the trash) and linked the amendment and
the statement of work under it, not under the older MSA of the same title; two EDGAR filings that only matched a
title were left for a person.
