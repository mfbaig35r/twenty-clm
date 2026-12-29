# clm-mathlex

Checks a Twenty CLM contract's decided facts against the contract itself with
[Mathlex](https://github.com/mfbaig35r/mathlex), the open kernel that checks legal
documents against their evidence. Twenty CLM is Mathlex's second producer (its
milestone M6).

```sh
cd apps/clm-mathlex
uv sync
TWENTY_API_KEY=... uv run clm-mathlex export <contract id> out/
uv run clm-mathlex check out/
```

## What it does

`export` reads one contract through Twenty's REST API: its latest document
version and that version's file, every extraction proposal, and who decided each
one (from the `EXTRACTION_DECIDED` events). It writes a Mathlex bundle:

- **Each fact a workspace member accepted** becomes a `decided` claim of the
  library type `example.clm-contract.contract`. The claim is located in the file
  as the kernel reads it: the proposal's quote is found again in the kernel's
  paragraphs, and the value inside it as the kernel renders the value. It rests
  on a sign-off in that member's name.
- **A fact still awaiting a decision is left out.** If the type requires it, the
  verdict's goal list says so. Model attestations come with Mathlex's question
  templates (its M7).
- **The trust root is a rehearsal** under Twenty CLM's own authority statement
  (`src/clm_mathlex/statement.json`). It approves the two library packages itself,
  signs every acceptance as `approver` (Twenty keeps no role the adapter can read),
  and assumes the exported file is the contract's latest version. No verdict from
  it can make a real final.

It prints what became of each fact: claims, and anything pending, unlocated,
unreadable, decided by no member, on an earlier version, or not in the type.

`check` runs the public kernel on the bundle and prints each document's status,
its findings (a playbook position the contract breaks, a value the contract shows
differently) and its goals.

## Notes

- Fetching the file asks Twenty for a presigned link
  (`/s/storage/sign-download`), which records a `VERSION_DOWNLOADED` event in the
  contract's audit log.
- The kernel reads `.docx` and plain text. Other files are refused.
- A decided claim is at most Assumed: it rests on a person's word, not on a
  source the kernel compares. A claim whose value the contract shows differently
  is Open.
- `src/clm_mathlex/library/` holds byte-for-byte copies of the Mathlex library
  packages `core` 2.0.0 and `example.clm-contract` 0.1.0 and 0.2.0 (`PROVENANCE.md`
  there); the adapter checks against 0.2.0.
- The kernel is the public `mathlex-kernel`, pinned by its release tag in
  `pyproject.toml` (Mathlex ADR 0019).

## Tests

`uv run pytest`: synthetic contracts only, and a recorded fake of Twenty's API.
They never touch a Twenty instance.
