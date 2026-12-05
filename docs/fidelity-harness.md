# Fidelity harness

Spike S4 from the build plan, in its first form. Nothing in the editing path gets switched on for customers
until it passes this on the design partner's corpus.

```
node --experimental-strip-types infra/fidelity-harness.mjs [folder] [--browser]
```

For every `.docx` in the folder (default `infra/samples`), the harness counts the features a redline must not
lose (`apps/twenty-clm/src/utils/count-ooxml-features.util.ts`): tracked insertions, deletions, moves and
formatting changes, comments and their anchors, numbering definitions and instances, sections, tables,
footnotes, endnotes, fields, bookmarks, images, styles and custom XML parts. It then pushes the file through:

| Path | What happens | Gate |
| --- | --- | --- |
| Add-in | upload through the storage routes, download again | bytes identical, every gated count equal |
| Export | counterparty copy | every gated count equal except comments, which drop by exactly the internal ones; no custom XML part left |
| Browser (`--browser`) | opened in OnlyOffice, one character typed with Track Changes on, force-saved | measured only: every gated count equal once the single expected insertion is allowed for |

Every round trip lands on one contract named "Fidelity harness", so the demo data stays clean. The run writes
`infra/fidelity-report.json` (git-ignored) with the full counts per file and path, and exits non-zero on a
gated failure, so it can run in CI against the private corpus on a self-hosted runner.

## Result on the samples, 5 December 2026

Three files, zero gated failures. The browser path keeps every counted feature; the only differences it
introduces are structural defaults OnlyOffice writes into a minimal package (a body `sectPr` on a fixture
that had none). Separator footnotes and endnotes, which every writer emits, are not counted.

## What the corpus must add

The samples are small and synthetic. The pass bar in the plan is zero lost revisions, comments or numbering
definitions on at least fifty real counterparty files: heavy tracked changes, nested numbering, tables,
footnotes, cross-references, mixed authors. Those files stay in the private corpus repository and never
appear here.
