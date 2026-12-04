# Twenty CLM Extension — Conceptual Requirements

Dec 3, 2026 · @Mirza Baig

## Overview

We will build a contract lifecycle management (CLM) product as an extension layer on top of Twenty, the open-source CRM, rather than writing a CLM from scratch. Twenty already supplies about half of what a CLM needs: custom objects, relationships, workflows, permissions, an API and file attachments. We add the legal-specific half: contract records and stages, document versioning, in-browser redlining, a clause library, approvals, e-signature, obligation and renewal tracking, and AI term extraction.

**Problem.** In-house legal teams and law firms pay a premium for closed CLMs such as Ironclad, LawVu and Lexion. Switching is expensive mainly because of data migration, which vendors quote as a large one-off cost. We already own a proven migration tool for LawVu and Lexion, which removes that barrier.

**Target customers.** Small and mid-sized in-house legal teams first, then law firms that manage client contracts. Both want a modern CLM without enterprise pricing or lock-in.

**Why Twenty.** It is open source (AGPL), actively maintained, built on Postgres with a GraphQL and REST API, and designed for custom objects. Building on it saves months of CRM plumbing, and a working relationship with Twenty's co-founder, Félix Malfait, gives a path to upstream contributions.

## Goals, non-goals and success measures

The first release succeeds if a legal team can move off LawVu or Lexion and run its full contract cycle in our product without falling back to email and shared drives.

**Goals**

- Cover all five lifecycle stages, from intake to renewal, in one system.
- Make redlining feel like Word Track Changes, with clean .docx round-trips.
- Turn migration into a selling point: existing contracts, metadata and dates imported and verified.
- Stay upgradeable: keep our code in Twenty's extension layer so upstream releases merge cleanly.
- Meet the security bar legal buyers expect, including audit trails and SOC 2 readiness.

**Non-goals for the first release**

- A full matter-management or e-billing system.
- Building our own e-signature engine; we integrate with existing providers.
- Replacing Word; we work alongside it through an add-in.

**Success measures** (targets to confirm)

- Migration: share of contracts imported with key dates and parties correct on first pass.
- Adoption: share of new contracts started in the product, not outside it.
- Speed: median days from intake to signature, compared with the customer's previous tool.
- Risk: renewals or notice deadlines missed (target zero).

## Personas and core journeys

Five roles use the product; attorneys and the legal admin are the daily users, and the rest touch it at specific moments.

| Persona | Who they are | What they need most |
| --- | --- | --- |
| Business requester | Sales, procurement or HR staff who need a contract | A simple intake form and status visibility without learning legal tools |
| Attorney / contract manager | In-house counsel or outside counsel doing the legal work | Templates, clause library, Word-quality redlining, version compare |
| Approver | Finance, a department head or the general counsel | Clear approval requests with a summary of risky terms |
| Legal ops / admin | Runs the legal team's systems and reporting | Workflow setup, permissions, ethical walls, dashboards, migrations |
| Counterparty | The other side's lawyer or signer | Receives drafts, returns redlines and signs; never sees internal notes |

**Core journeys**

1. Request to signature: a requester submits intake, an attorney drafts from a template, negotiates with the counterparty, routes for approval, and sends for e-signature.
2. Third-party paper: a counterparty's .docx arrives, is uploaded as version 1, compared against our playbook clauses, redlined and returned.
3. Renewal: the system flags a notice deadline 90 days out, the owner decides to renew, renegotiate or terminate, and the outcome is recorded.
4. Migration: an admin imports the legacy repository, reviews extraction results, and signs off before go-live.
5. Search and report: an attorney finds every contract with an uncapped indemnity, or every renewal due next quarter.

## Contract lifecycle

The product must carry a contract through five stages, and the record's status field moves with it. Renewal loops the contract back to negotiation or ends it.

1. **Intake.** A request form captures contract type, counterparty, value, dates and business owner, from a web form, email, Slack or Teams. Triage routes it to the right attorney, and low-risk requests such as NDAs can go straight to self-service. Status: Requested.
2. **Drafting.** The attorney generates a first draft from a template and approved clauses, or uploads third-party paper. Status: Draft.
3. **Negotiation and approval.** Redlines are exchanged with the counterparty, every version is kept, and internal approvals run on rules such as value or deviation from standard terms. Status: In negotiation, then Pending approval, then Approved.
4. **Signature.** The final version goes out for e-signature; the signed PDF and certificate return automatically. Status: Out for signature, then Signed.
5. **Post-signature.** The executed contract is stored immutably, key terms and obligations are tracked, and renewal and notice alerts fire on schedule. Status: Active, then Expiring, then Renewed, Terminated or Expired.

These stages replace Twenty's sales pipeline stages on the Contract object, so the familiar Kanban view works for contracts out of the box.

## Data model

We reuse Twenty's Company and Person objects as counterparties and contacts, and add eight custom objects for the legal layer. Files live in blob storage; Postgres holds everything about them.

| Object | Source | Key fields | Relations |
| --- | --- | --- | --- |
| Company | Twenty (reused) | Name, domain, legal entity name, jurisdiction | Has many Contracts |
| Person | Twenty (reused) | Name, email, role, company | Signer or reviewer on Contracts |
| Contract | New | Title, type, status, value, currency, effective date, end date, notice period, auto-renew flag, owner, governing law | Belongs to Company; has many Versions, Obligations, Approvals |
| Document Version | New | Version number, storage key (S3 path), SHA-256 hash, file type, uploaded by, uploaded at, source (internal / counterparty / signed) | Belongs to Contract |
| Template | New | Name, contract type, .docx storage key, variables, active flag | Used by Contracts |
| Clause | New | Title, category, standard text, fallback positions, risk level, guidance notes | Used by Templates; matched against Versions |
| Obligation | New | Description, owner, due date, recurrence, status | Belongs to Contract |
| Approval | New | Step, approver, decision, comment, decided at | Belongs to Contract and Version |
| Signature Request | New | Provider, envelope ID, signers, status, sent at, completed at | Belongs to Contract and final Version |
| Matter / Ethical Wall | New | Name, members allowed, members blocked | Restricts access to Contracts |

**Storage rules**

- Every version is a new file in S3-compatible storage with bucket versioning on; nothing is overwritten.
- Signed versions go to an object-locked (WORM) bucket so they provably cannot change.
- The Postgres record stores the hash, so any file can be checked against what was signed.

## Functional requirements

Requirements are grouped by module and marked Must (first release), Should (soon after) or Could (later). Redlining and migration carry the most Musts because they decide whether a team can switch at all.

| ID | Module | Requirement | Priority |
| --- | --- | --- | --- |
| INT-1 | Intake | Configurable request forms per contract type, creating a Contract in Requested status | Must |
| INT-2 | Intake | Requesters see status and comments without a full legal seat | Should |
| INT-3 | Intake | Triage rules route each request to the right attorney or queue by contract type, value, region or business unit, with manual reassignment | Must |
| INT-4 | Intake | Conditional forms: questions shown or hidden based on earlier answers, with required attachments per contract type | Should |
| INT-5 | Intake | Submit requests by email, Slack or Microsoft Teams as well as the web form, each creating the same Contract record | Should |
| INT-6 | Intake | Self-service for low-risk contracts such as NDAs: generated from an approved template and sent for signature without legal review, within limits legal sets | Should |
| INT-7 | Intake | Intake reporting: request volume, backlog by attorney and time to first response | Could |
| DRF-1 | Drafting | Generate a .docx from a template, filling variables from the Contract record | Must |
| DRF-2 | Drafting | Insert clauses from the library, with fallback positions shown | Should |
| RED-1 | Redlining | Edit .docx in the browser with tracked changes, comments and accept/reject | Must |
| RED-2 | Redlining | Round-trip .docx from outside counsel with no loss of tracked changes or formatting | Must |
| RED-3 | Redlining | Every save creates a new Document Version with author and timestamp | Must |
| RED-4 | Redlining | Compare any two versions as a redline | Must |
| RED-5 | Redlining | Internal comments hidden from the counterparty on export | Must |
| RED-6 | Redlining | Word add-in to open, save and compare contracts from desktop Word | Should |
| RED-7 | Redlining | Flag clauses that deviate from the library's standard text | Could |
| APP-1 | Approvals | Rule-based approval routing (value, type, deviation) using Twenty workflows | Must |
| APP-2 | Approvals | Approve or reject from email or Slack | Could |
| SIG-1 | Signature | Send the final version to an e-signature provider and store the signed PDF on completion | Must |
| SIG-2 | Signature | Support at least two providers, starting with Docusign | Should |
| REP-1 | Repository | Full-text search across contracts and versions | Must |
| REP-2 | Repository | Filter and save views by type, status, counterparty, value and dates | Must |
| OBL-1 | Obligations | Renewal and notice-deadline alerts at configurable lead times | Must |
| OBL-2 | Obligations | Track recurring obligations with owners and due dates | Should |
| AI-1 | AI extraction | Extract parties, dates, value, renewal and notice terms from uploaded contracts, with a human review step | Must |
| AI-2 | AI extraction | Answer questions across the repository, citing the clause | Could |
| MIG-1 | Migration | Import contracts, metadata and versions from LawVu and Lexion using the existing migration tool | Must |
| MIG-2 | Migration | Reconciliation report: counts in versus counts out, plus extraction confidence per field | Must |
| ADM-1 | Admin | Role-based permissions down to contract type and field | Must |
| ADM-2 | Admin | Ethical walls by matter or client | Should |
| ADM-3 | Admin | Immutable audit log of views, edits, downloads and approvals | Must |
| ADM-4 | Admin | SSO through SAML/OIDC, built in our layer | Must |
| RPT-1 | Reporting | Dashboards for cycle time, volume by stage and upcoming renewals | Should |

## Architecture

Twenty runs unchanged as the core; our CLM extension is packaged as a Twenty app, and heavy services run as separate containers that talk to it over the API and webhooks.

&#91;embedded content: system architecture · 4 layers\]

Users reach Twenty's UI and API; the extension adds the legal objects and controls; the editor, e-signature, AI and migration services do the heavy lifting; and everything lands in Postgres (records) or blob storage (files).

- **Editor service.** OnlyOffice runs in its own container. Twenty opens it with a signed link to the file in S3; on save, it calls our webhook, which writes a new Document Version.
- **Word add-in.** A small web app inside desktop Word, hosted separately, using the same API to open, save and compare contracts.
- **AI extraction.** A service that reads uploaded contracts, writes proposed field values with confidence scores, and waits for human approval.
- **Upgrade rule.** No edits to Twenty's core code; anything we need there goes upstream as a pull request.

## Security, compliance and trust

Trust is the main business risk: legal buyers will not load contracts into a new tool without proof of controls. These are entry requirements, not features.

- **Identity.** SSO through SAML 2.0 and OIDC (for example via Keycloak), SCIM user provisioning, and enforced MFA.
- **Access control.** Roles down to contract type and field, ethical walls by matter or client, and time-limited external links for counterparties.
- **Audit.** An append-only log of every view, download, edit, approval and permission change, exportable for review.
- **Integrity.** Hashes on every version, object-locked storage for signed contracts, and a chain of custody from draft to signature.
- **Encryption.** TLS in transit, encryption at rest for Postgres and blob storage, with customer-managed keys as a later option.
- **Data residency.** Region choice per customer (US, EU, and later others), since many legal buyers require it.
- **AI data handling.** No customer contracts used to train models, documented model providers, and the option to turn AI off per workspace.
- **Certification.** SOC 2 Type II readiness from day one, with a Type I report before the first paid enterprise customer. ISO 27001 can follow.
- **Resilience.** Daily backups, tested restores, and a stated recovery time and recovery point for each tier.

## Licensing and open-source posture

We publish our changes under AGPL and sell hosting, support, onboarding and migration; the one hard rule is to avoid relying on Twenty's commercially licensed files. This is a working view, not legal advice, and needs a lawyer's review before launch.

| Component | Licence | What it means for us |
| --- | --- | --- |
| [Twenty](https://openapps.pro/apps/twenty) core | AGPLv3 | Modifications to the hosted server must be published. We plan to do this anyway. |
| Twenty files marked `@license Enterprise` | Commercial ([about 240 server files](https://openapps.pro/apps/twenty)) | Cover billing, SSO and advanced permissions. We either build our own SSO and permission layer, or license these from Twenty. |
| [ONLYOFFICE Docs](https://linuxiac.com/onlyoffice-docs-9-4-removes-community-connection-limit/) Community | AGPLv3 with attribution terms | Since version 9.4 (May 2026) there is no 20-connection cap. Modified builds must carry attribution and be labelled as modified; the ONLYOFFICE name and logo are not licensed. |
| Collabora Online | MPL 2.0 source; Collabora's own builds under its subscription terms | The free CODE build is aimed at testing and small teams, so production use means building from source or buying a subscription. |
| Our extension, Word add-in and migration tool | AGPLv3 (proposed) | Keeps us consistent with Twenty and gives Félix's team a clean path to upstream useful pieces. |

**Implications**

- Ethical walls and field-level permissions may overlap with Twenty's enterprise permission code; confirm with Twenty before designing ADM-1 and ADM-2.
- Revenue comes from the hosted service, migration, support and compliance, not from the code itself, so a competitor can legally reuse what we publish.
- Ask Twenty early whether a CLM built on its platform can be listed in its app marketplace or offered as a partner product.

## Phased roadmap

Phase 2 is the first release we can sell; phases 1 and 2 are a medium-sized build, and phase 3 is where most of the hard, human-reviewed work sits.

&#91;embedded content: phased roadmap · 4 phases, 3 gates\]

Each gate is a real-customer test, so a design-partner team should be lined up before phase 1 ends. Durations are left open until the build plan is sized; the split of architecture and build work across AI models still needs human review at every gate.

## Risks, open questions and assumptions

The two risks most likely to sink the product are .docx fidelity and buyer trust; both need early proof, not late polish.

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Tracked changes or formatting lost on .docx round-trip | Attorneys stop trusting the editor and go back to Word | Build a test corpus of real counterparty files from migrations; ship the Word add-in early as a fallback |
| Legal buyers stall on security review | Long sales cycles, no enterprise deals | Start SOC 2 controls in phase 1; publish a security overview and data-flow diagram |
| Twenty's upstream changes break our extension | Upgrade pain, slower releases | Stay in the apps/SDK layer, pin versions, run our tests against each Twenty release |
| AI extraction misses a renewal or notice date | Exactly the failure customers pay to avoid | Human review step, confidence scores per field, and reconciliation against source documents |
| Overlap with Twenty's enterprise-licensed permission code | Licence conflict or rework | Clarify scope with Twenty before building ADM-1 and ADM-2 |
| AI-built code ships without enough review | Security or data-integrity bugs | Human code review and security testing on permissions, storage and signature flows |

**Open questions**

- [ ] Which e-signature providers do target customers use besides Docusign?
- [ ] Self-hosted option for customers, or cloud only?
- [ ] Which data regions are required at launch?
- [ ] Would Twenty partner formally or list the CLM in its marketplace?
- [ ] Pricing model: per seat, per contract volume, or platform fee plus migration?

**Assumptions**

- The existing LawVu and Lexion migration tool can be adapted to write into the data model above.
- Twenty's custom objects, workflows and SDK can carry the Contract stages and approval rules without core changes.
- OnlyOffice is the default editor; Collabora stays the fallback if fidelity or licensing changes.

## Sources

- [Open Apps: Twenty profile, licensing and architecture](https://openapps.pro/apps/twenty)
- [Linuxiac: ONLYOFFICE Docs 9.4 removes Community connection limit](https://linuxiac.com/onlyoffice-docs-9-4-removes-community-connection-limit/)
