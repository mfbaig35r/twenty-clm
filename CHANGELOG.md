# Changelog

## 0.1.0 (2026-12-06)

First version offered outside the project. Built as a Twenty CRM app (twenty-sdk 2.66.0) with MinIO or S3 for
documents and OnlyOffice as an optional editor.

- Contracts, document versions (hashed, app-write-only, presigned upload and download), templates and drafting,
  intake routing, approvals, signature requests, obligations with a daily renewal sweep, matters, routing rules.
- Clause layer: every .docx version is cut into clauses from its own structure; rules type them and read parties,
  dates, amounts, durations, defined terms and governing law as Document facts anchored to clauses; a configured
  model names a subject and summary per clause, resolves the parties, writes a cited digest, proposes the contract's
  metadata as verified proposals (opt-in auto-accept into empty fields) and the duties as proposed obligations.
  Clause-by-clause comparison of any two versions. Four agent tools.
- Counterparty consolidation: duplicate Companies and People proposed from name keys and document aliases, merged
  one confirmed decision at a time.
- Append-only audit chain of document events (hash-chained, daily signed export to write-once storage), including
  one event per model call with latency and tokens; a Model activity tab on Metrics.
- Security: workspace roles decide; routes probe the caller's right before acting as the app; API keys refused on
  member routes unless a dev flag is set. `docs/security-overview.md` and `docs/security-matrix.md`.
- Evaluations of clause labels, auto-accepted values and proposed obligations on a real repository (`docs/eval-*`).
- Known limits and the asks made of Twenty: `docs/clause-layer.md`, `docs/upstream-asks.md`.
