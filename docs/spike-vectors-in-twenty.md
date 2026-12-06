# Spike: can a Twenty object hold and search vectors?

5 December 2026, `twenty-sdk` 2.66.0, the `twenty-app-dev` image (Postgres 18.7, Alpine).

## Question

Could repository retrieval (chunk, embed, nearest-neighbour search with citations) live entirely inside the
Twenty app, in TypeScript, with no second runtime and no second database?

## What was checked

| Check | Result |
| --- | --- |
| Field types an app may declare | `TEXT`, `RICH_TEXT`, `ARRAY` (of strings), `RAW_JSON`, `NUMBER`, `NUMERIC`, the composites, relations, and `TS_VECTOR`. No vector or embedding type. |
| `TS_VECTOR` | Postgres full-text search, managed by the server (`searchVector` on every object, GIN index). Its only filter is `search: String`. |
| The `VECTOR_SEARCH` filter operand in the SDK | The operand for that full-text field. Nothing to do with embeddings. |
| Query filters on `RAW_JSON` or `ARRAY` fields | Equality, contains, emptiness. No distance operator, no ordering by similarity. |
| pgvector in the dev image | Not installed, and not available to install (`pg_available_extensions` has no `vector`). |
| Raw SQL from a logic function | None. Functions reach data only through the typed clients. |
| AI helpers in the function SDK | `ai.generate` (text generation through the workspace's AI setup). No embedding call. |
| Bulk reads through the API | 200 versions with their full text, 17 MB, in 0.21 s on the laptop. Fast enough that a brute-force cosine pass over a few thousand JSON-stored embeddings is feasible for a demo, not for a product. |

## Answer

No. A Twenty object cannot hold a vector as a vector, and nothing in the query layer can order by
similarity. Embeddings could be stored as JSON arrays on a technical object, but every search would have to
read every chunk's array through the API and compute cosine in the function. That works as a demo on a few
thousand chunks and stops working as a product, and it burns the application's call budget on each query.

## Consequences

- Retrieval needs a store that can do nearest-neighbour: pgvector in a Postgres we control, or a hosted
  vector index. That is a service beside Twenty whatever language it is written in.
- The language question is therefore separate from the storage question. Chunking and embedding calls can be
  TypeScript inside the app or in that service; the service itself can be Node with `pgvector`.
- Twenty's own full-text search already covers keyword retrieval over document text today (the
  `extractedText` field is searchable). The gap is semantic and clause-level retrieval, not search as such.

## Upstream ask

A `VECTOR` field type with a dimension, a similarity filter or an `orderBy` by distance, and pgvector in the
reference images would let apps keep embeddings beside their records with the same permissions and tenancy.
Added to `docs/upstream-asks.md`.
