# Security overview

What protects contract data in Twenty CLM, and which part is Twenty's and which is ours. Written for the
customer's security review; the engineering detail behind each row is in `docs/security-matrix.md`.

## Data flow

```mermaid
flowchart LR
  subgraph Browser["Member's browser"]
    UI[Twenty UI and CLM panels]
    ED[OnlyOffice editor page]
  end
  subgraph Word["Member's Word"]
    AD[CLM task pane]
  end
  subgraph Twenty["Twenty (self-hosted)"]
    API[GraphQL and REST APIs]
    LF[CLM logic functions]
    DB[(Postgres: records, audit events)]
  end
  subgraph Storage["Object storage"]
    V[(versions bucket, versioned)]
    S[(signed bucket, object lock)]
  end
  OO[OnlyOffice Docs]
  AI[AI provider, optional]

  UI -->|session token| API
  AD -->|API key or SSO token| API
  API --> DB
  UI -->|app routes| LF
  LF --> DB
  LF -->|presigned URLs| V
  LF -->|signed copies, daily log export| S
  UI -->|presigned PUT and GET| V
  ED <-->|JWT-signed config| OO
  OO -->|presigned GET| V
  OO -->|save callback, JWT| LF
  LF -.->|document text only, when enabled| AI
```

Documents move between the browser or Word and the buckets on short-lived presigned URLs; Twenty never proxies
file bytes except when a logic function reads a file to hash it, extract its text, fill a template or strip
comments. OnlyOffice fetches documents from the bucket and posts saves to the app. Nothing reaches an AI
provider unless the workspace turns one on, and then only the extracted text of a version.

## Controls

| Concern | Control | Whose |
| --- | --- | --- |
| Who can sign in | SSO through the customer's identity provider, MFA, session policy | Twenty (Organization licence for SSO) |
| Who can see and change which records | Workspace roles with object and field permissions; row-level rules for ethical walls on the Organization licence. The derived objects (versions, clauses, facts) carry the contract's matter so the same wall can be set on them | Twenty, configured by `infra/setup-workspace-roles.mjs` |
| App actions respect roles | Every mutating route asks Twenty whether the calling member may update the target record before acting; the model routes that act on a version (type, parties, digest, obligations) check the version's contract; workspace-wide routes (backfills, facts refresh, re-index, auto-accept and its revert, the daily sweeps started by hand) are open only to a role holding the Workspace Apps permission, tested by reading the app's own settings in the caller's context; the consolidation candidates are read in the caller's context so row rules apply | Ours |
| Files attach only to their own record | A storage key handed back after a presigned upload must sit under `contracts/<id>/` or `templates/<id>/` for the record it is attached to; anything else is refused | Ours |
| API keys on app routes | Refused unless the workspace opts in; a key acts with the app's role, so this is off in production | Ours |
| Files cannot be altered | Every version is a new object in a versioned bucket; each carries a SHA-256 taken at write time; a Verify action re-hashes the stored bytes. A member can upload internal or counterparty paper; marking a version signed, exported, migrated or generated through the route is for administrators and the app's own routes | Ours, on the storage provider's versioning |
| Signed contracts and audit exports cannot be deleted | Object lock in COMPLIANCE mode for the retention period; verified by the security matrix | Storage provider, configured by us |
| Who did what | Append-only Document Event object, hash-chained on a unique sequence, written only by the app; member names resolved at write time. The event's detail carries ids, decisions and lengths, never free text, addresses or document content: a rejection comment, a renewal note or an inbound email's sender stay on their records, where roles and erasure apply, not in the 7-year export every role can read | Ours |
| Audit log survives the database | Daily export of new events, chain-checked from the previous export's head and HMAC-signed, into the object-locked bucket | Ours |
| Record-level audit trail | Twenty's timeline and audit log on each record | Twenty |
| File access | Presigned URLs, five minutes for downloads, fifteen for uploads, signed per request after the member's read permission on the record is checked | Ours |
| Editor access | Editor sessions are JWT-signed configs with a one-hour document URL; saves are accepted only with a valid OnlyOffice token and session token | Ours and OnlyOffice |
| Secrets | Application variables marked secret are write-only in the UI and never reach front components | Twenty |
| What the app's own role can read | The CLM objects, Company, Person and the member directory, nothing else in the workspace (no notes, tasks, messages, calendar, opportunities) | Ours |
| Outbound traffic from functions | The hosts the functions call (storage, OnlyOffice, the model endpoint) are operator settings, so the manifest declares no `allowedOutboundHosts`, as the SDK guidance asks when hosts are configuration. Only a role with the Workspace Apps permission can set them, every model call is an audit event, and the operator's own egress controls apply | Twenty and the operator |
| What leaves the house in a document | Counterparty copy strips internal comments and the add-in's marker part before export, and the export is itself a recorded version | Ours |
| AI | Off by default. With a provider configured (Anthropic, OpenAI, or an OpenAI-compatible endpoint such as Azure, all host-allowlisted) five passes send text out: field extraction (up to 60,000 characters of a version), clause labelling (1,200-character excerpts of up to 240 clauses), parties (the opening and signature block, about 6,000 characters), the digest (clause summaries and facts), and obligations (500-character excerpts of every clause, up to 30,000 characters), plus the names in OUR_ENTITIES. Provider and model are recorded on every proposal and every model call is an audit event with sizes and tokens, never prompt text. No proposal reaches a field without a person's click unless auto-accept is switched on, and then only verified, confident values into empty fields | Ours |
| Input validation | Request form validates client side; Twenty validation rules declared for title and date order, enforced where the edition supports them | Both; see known limits |

## What we do not do

- We do not store files in Twenty's database or on its disk.
- We do not keep copies of credentials; the app's own S3 key is the only secret we hold, as a Twenty variable.
- We do not call any third party except the configured storage, the configured document server, and the AI
  provider if one is enabled.
- We do not let the app delete anything: its role has no delete on any object, and versions and events cannot be
  deleted by any role.

## Known limits

- Validation rules are not enforced on every Twenty edition; the request form enforces the same rules in the
  browser, and REST writes rely on the role matrix rather than on field validation.
- A run triggered by an API key cannot be checked against the key's role inside a route, which is why API keys
  are refused on routes by default. People are always checked.
- The browser editor opens in its own tab because Twenty sandboxes embedded frames; the link carries the signed
  config in the URL fragment, which browsers do not send to servers.

## Verifying

`node infra/security-matrix.mjs` runs the role matrix, the route checks, presigned URL tampering and expiry, the
object-lock behaviour and the validation rules against a workspace and prints the findings. Run it before each
gate and after any change to roles, routes or storage.
