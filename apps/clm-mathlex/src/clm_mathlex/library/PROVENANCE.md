# Provenance

Byte-for-byte copies of two packages of the Mathlex library, as the public
Mathlex repository carries them under `corpus/twenty-clm/library/`
(https://github.com/mfbaig35r/mathlex, Apache-2.0):

| Path | What |
|---|---|
| `core/2.0.0/` | `core` 2.0.0: claim kinds, named derivations and the US federal holiday calendar (5 U.S.C. 6103) for 2026 to 2030. |
| `example.clm-contract/0.1.0/` | `example.clm-contract` 0.1.0: a synthetic type over the facts a contract lifecycle system extracts, with invented positions tiered preferred, acceptable or walk-away. No firm's playbook and not legal advice. |
| `example.clm-contract/0.2.0/` | 0.1.0 with one untiered rule more, which Mathlex ADR 0018 allows: where the contract states an end date, it is not before the effective date. The adapter checks against this version. |

A test checks that `core`'s manifest, built from these files, has the address the
Mathlex corpus records for it.
