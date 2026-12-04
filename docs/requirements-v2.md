# Twenty CLM Extension — Conceptual Requirements

Dec 3, 2026 · v2 · @Mirza Baig

## Changes from v1

v2 corrects the Twenty licensing picture against Twenty's own docs, resolves three requirements that could not be built in the extension layer, re-orders the redlining priorities around the Word add-in, settles the open-source posture, and maps every requirement to a phase.

- **Licensing corrected.** Twenty's self-hosted Free tier already includes custom roles with object-level and field-level permissions. SSO, row-level permissions and audit logs are in the paid Organization (Self-Hosted) tier; SCIM is Enterprise. We license Organization per customer workspace rather than building our own SSO and permission layer.
- **Three Musts re-homed.** SSO (ADM-4), ethical walls (ADM-2) and record-level audit (ADM-3) are supplied by the Twenty licence, not our code. Our own append-only log covers document events the Twenty log cannot see.
- **Redlining re-ordered.** The Word add-in is now a Must for the first release; in-browser redlining becomes a Should, gated on a .docx fidelity test with a stated pass bar.
- **Open-source posture settled.** The project is open source at its core. Everything we write is MIT: the migration tool (ours, built from scratch, already MIT), the Twenty extension, the Word add-in and the side services. One licence, no copyleft to explain. Revenue comes from hosting, migration services, support and compliance, and the pricing model is deferred until after Gate 2.
- **Counterparties and requesters placed.** Twenty has no guest user. Counterparties live entirely in the editor and signature services; requesters use a lightweight request portal and notifications, not a Twenty seat.
- **Kanban wording fixed.** A status select field on Contract drives the Kanban; Twenty's Opportunity pipeline is untouched.
- **Phase column added** to the requirements table, and the roadmap and architecture diagrams are written out in text.
- **Editor placement corrected (later on Dec 3).** Twenty record page layouts support an IFRAME widget, so the browser editor sits in a tab on the Contract page rather than on a linked page. Front components still cannot host it directly. The `twenty-sdk` package is MIT, so the licence check on bundling is closed.
- **Sources replaced** with primary vendor documentation.

## Overview

We will build a contract lifecycle management (CLM) product as an extension layer on top of Twenty, the open-source CRM, rather than writing a CLM from scratch. Twenty already supplies about half of what a CLM needs: custom objects, relationships, workflows, roles and permissions, an API, webhooks and file attachments. We add the legal-specific half: contract records and stages, document versioning, Word-quality redlining, a clause library, approvals, e-signature, obligation and renewal tracking, and AI term extraction.

**Problem.** In-house legal teams and law firms pay a premium for closed CLMs such as Ironclad, LawVu and Lexion. Switching is expensive mainly because of data migration, which vendors quote as a large one-off cost. We already have a proven, MIT-licensed migration tool for LawVu and Lexion, built from scratch by us, which removes that barrier.

**Target customers.** Small and mid-sized in-house legal teams first, then law firms that manage client contracts. Both want a modern CLM without enterprise pricing or lock-in.

**Why Twenty.** It is open source (AGPL), actively maintained, built on Postgres with a GraphQL and REST API, and designed for custom objects. Twenty 2.0 ships an apps platform: TypeScript packages that declare objects, roles, logic functions, workflows and front components, deployable privately to a workspace or listed on Twenty's marketplace. Building on it saves months of CRM plumbing, and a working relationship with Twenty's co-founder, Félix Malfait, gives a path to upstream contributions and a partner listing.

## Goals, non-goals and success measures

The first release succeeds if a legal team can move off LawVu or Lexion and run its full contract cycle in our product and Word without falling back to email and shared drives.

**Goals**

- Cover all five lifecycle stages, from intake to renewal, in one system.
- Make redlining work where attorneys already work: a Word add-in first, with clean .docx round-trips, and in-browser editing once it passes the fidelity bar.
- Turn migration into a selling point: existing contracts, metadata and dates imported and verified.
- No lock-in in either direction: the importer is open source, and a matching exporter ships with the first release.
- Stay upgradeable: keep our code in Twenty's apps layer so upstream releases merge cleanly.
- Meet the security bar legal buyers expect, including audit trails and SOC 2 readiness.

**Non-goals for the first release**

- A full matter-management or e-billing system.
- Building our own e-signature engine; we integrate with existing providers.
- Building our own SSO, SCIM or row-level permission engine; we license Twenty's.
- Replacing Word; we work alongside it through an add-in.

**Success measures** (targets to confirm with the design partner)

- Migration: share of contracts imported with key dates and parties correct on first pass.
- Adoption: share of new contracts started in the product, not outside it.
- Speed: median days from intake to signature, compared with the customer's previous tool.
- Risk: renewals or notice deadlines missed (target zero).
- Fidelity: share of counterparty .docx files that round-trip with every revision, comment and numbered paragraph intact (target 100 percent on the test corpus).

## Personas and core journeys

Five roles use the product; attorneys and the legal admin are the daily users, and the rest touch it at specific moments. Only attorneys, approvers and admins hold Twenty seats.

| Persona | Who they are | Where they work | What they need most |
| --- | --- | --- | --- |
| Business requester | Sales, procurement or HR staff who need a contract | Request portal, email, Slack or Teams; no Twenty seat | A simple intake form and status visibility without learning legal tools |
| Attorney / contract manager | In-house counsel or outside counsel doing the legal work | Twenty and the Word add-in | Templates, clause library, Word-quality redlining, version compare |
| Approver | Finance, a department head or the general counsel | Twenty, email or Slack | Clear approval requests with a summary of risky terms |
| Legal ops / admin | Runs the legal team's systems and reporting | Twenty settings and our admin pages | Workflow setup, permissions, ethical walls, dashboards, migrations |
| Counterparty | The other side's lawyer or signer | Time-limited links into the editor and signature services; never inside Twenty | Receives drafts, returns redlines and signs; never sees internal notes |

**Core journeys**

1. Request to signature: a requester submits intake, an attorney drafts from a template, negotiates with the counterparty, routes for approval, and sends for e-signature.
2. Third-party paper: a counterparty's .docx arrives, is uploaded as version 1, compared against our playbook clauses, redlined in Word through the add-in and returned.
3. Renewal: the system flags a notice deadline 90 days out, the owner decides to renew, renegotiate or terminate, and the outcome is recorded.
4. Migration: an admin imports the legacy repository, reviews extraction results, and signs off before go-live.
5. Search and report: an attorney finds every contract with an uncapped indemnity, or every renewal due next quarter.

## Contract lifecycle

The product must carry a contract through five stages, and the record's status field moves with it. Renewal loops the contract back to negotiation or ends it.

1. **Intake.** A request form captures contract type, counterparty, value, dates and business owner, from the request portal, email, Slack or Teams. Triage routes it to the right attorney, and low-risk requests such as NDAs can go straight to self-service. Status: Requested.
2. **Drafting.** The attorney generates a first draft from a template and approved clauses, or uploads third-party paper. Status: Draft.
3. **Negotiation and approval.** Redlines are exchanged with the counterparty, every version is kept, and internal approvals run on rules such as value or deviation from standard terms. Status: In negotiation, then Pending approval, then Approved.
4. **Signature.** The final version goes out for e-signature; the signed PDF and certificate return automatically. Status: Out for signature, then Signed.
5. **Post-signature.** The executed contract is stored immutably, key terms and obligations are tracked, and renewal and notice alerts fire on schedule. Status: Active, then Expiring, then Renewed, Terminated or Expired.

Status is a select field on the Contract object. Twenty's Kanban view groups any object by any select field, so contracts get a working board with no changes to Twenty's Opportunity pipeline.

## Data model

We reuse Twenty's Company and Person objects as counterparties and contacts, and add eight custom objects for the legal layer. Files live in blob storage; Postgres holds everything about them.

| Object | Source | Key fields | Relations |
| --- | --- | --- | --- |
| Company | Twenty (reused) | Name, domain, legal entity name, jurisdiction | Has many Contracts |
| Person | Twenty (reused) | Name, email, role, company | Signer or reviewer on Contracts |
| Contract | New | Title, type, status, value, currency, effective date, end date, notice period, auto-renew flag, owner, governing law | Belongs to Company; has many Versions, Obligations, Approvals |
| Document Version | New | Version number, storage key (S3 path), SHA-256 hash, file type, uploaded by, uploaded at, source (internal / counterparty / signed), authoring surface (add-in / browser / upload) | Belongs to Contract |
| Template | New | Name, contract type, .docx storage key, variables, active flag | Used by Contracts |
| Clause | New | Title, category, standard text, fallback positions, risk level, guidance notes | Used by Templates; matched against Versions |
| Obligation | New | Description, owner, due date, recurrence, status | Belongs to Contract |
| Approval | New | Step, approver, decision, comment, decided at | Belongs to Contract and Version |
| Signature Request | New | Provider, envelope ID, signers, status, sent at, completed at | Belongs to Contract and final Version |
| Matter | New | Name, client, members allowed, members blocked | Row-level permission scope for Contracts |

**Storage rules**

- Every version is a new file in S3-compatible storage with bucket versioning on; nothing is overwritten.
- Signed versions go to an object-locked (WORM) bucket so they provably cannot change.
- The Postgres record stores the hash, so any file can be checked against what was signed.

**Internal comments.** A .docx comment has no "internal" flag. Internal comments are marked by a reserved author prefix and recorded in a custom XML part; the export step strips both before a file leaves for the counterparty, and the stripped file is itself stored as a version.

## Functional requirements

Requirements are grouped by module and marked Must (first release), Should (soon after) or Could (later), and each carries the phase in which it lands. Migration and the Word add-in carry the most Musts because they decide whether a team can switch at all.

| ID | Module | Requirement | Priority | Phase |
| --- | --- | --- | --- | --- |
| INT-1 | Intake | Configurable request forms per contract type, creating a Contract in Requested status | Must | 2 |
| INT-2 | Intake | Requesters see status and comments through the request portal and notifications, without a Twenty seat | Should | 3 |
| INT-3 | Intake | Triage rules route each request to the right attorney or queue by contract type, value, region or business unit, with manual reassignment | Must | 2 |
| INT-4 | Intake | Conditional forms: questions shown or hidden based on earlier answers, with required attachments per contract type | Should | 3 |
| INT-5 | Intake | Submit requests by email, Slack or Microsoft Teams as well as the portal, each creating the same Contract record | Should | 3 |
| INT-6 | Intake | Self-service for low-risk contracts such as NDAs: generated from an approved template and sent for signature without legal review, within limits legal sets | Should | 3 |
| INT-7 | Intake | Intake reporting: request volume, backlog by attorney and time to first response | Could | 4 |
| DRF-1 | Drafting | Generate a .docx from a template, filling variables from the Contract record | Must | 2 |
| DRF-2 | Drafting | Insert clauses from the library, with fallback positions shown | Should | 3 |
| RED-1 | Redlining | Word add-in to open, save and compare contracts from desktop Word, with tracked changes and comments native to Word | Must | 1 |
| RED-2 | Redlining | Round-trip .docx from outside counsel with no loss of tracked changes, comments or formatting, proven on the fidelity corpus | Must | 1 |
| RED-3 | Redlining | Every save creates a new Document Version with author, timestamp and authoring surface | Must | 1 |
| RED-4 | Redlining | Compare any two versions as a redline | Must | 2 |
| RED-5 | Redlining | Internal comments hidden from the counterparty on export, using the marking scheme in the data model | Must | 2 |
| RED-6 | Redlining | Edit .docx in the browser with tracked changes, comments and accept/reject, enabled only after the fidelity corpus passes (see Risks) | Should | 3 |
| RED-7 | Redlining | Flag clauses that deviate from the library's standard text | Could | 4 |
| APP-1 | Approvals | Rule-based approval routing (value, type, deviation) using Twenty workflows | Must | 2 |
| APP-2 | Approvals | Approve or reject from email or Slack | Could | 4 |
| SIG-1 | Signature | Send the final version to an e-signature provider and store the signed PDF on completion | Must | 2 |
| SIG-2 | Signature | Support at least two providers, starting with Docusign | Should | 4 |
| REP-1 | Repository | Full-text search across contracts and versions | Must | 2 |
| REP-2 | Repository | Filter and save views by type, status, counterparty, value and dates | Must | 1 |
| OBL-1 | Obligations | Renewal and notice-deadline alerts at configurable lead times | Must | 2 |
| OBL-2 | Obligations | Track recurring obligations with owners and due dates | Should | 3 |
| AI-1 | AI extraction | Extract parties, dates, value, renewal and notice terms from uploaded contracts, with a human review step | Must | 2 |
| AI-2 | AI extraction | Answer questions across the repository, citing the clause | Could | 4 |
| MIG-1 | Migration | Import contracts, metadata and versions from LawVu and Lexion using the existing migration tool | Must | 1 |
| MIG-2 | Migration | Reconciliation report: counts in versus counts out, plus extraction confidence per field | Must | 1 |
| ADM-1 | Admin | Role-based permissions down to contract type and field, using Twenty custom roles (included in the self-hosted Free tier) | Must | 1 |
| ADM-2 | Admin | Ethical walls by matter or client, using Twenty row-level permissions (Organization tier) scoped by the Matter object | Should | 3 |
| ADM-3 | Admin | Audit: Twenty's audit log (Organization tier) for record events, plus our append-only document log for file views, downloads, exports, approvals and signature events | Must | 2 |
| ADM-4 | Admin | SSO through SAML 2.0, Google Workspace or Microsoft Entra ID, using Twenty's Organization tier; MFA enforced at the identity provider | Must | 2 |
| ADM-5 | Admin | SCIM provisioning, through Twenty Enterprise or a later Twenty tier change | Could | 4 |
| RPT-1 | Reporting | Dashboards for cycle time, volume by stage and upcoming renewals | Should | 3 |

## Architecture

Twenty runs unchanged as the core; our CLM extension is packaged as a Twenty app, and heavy services run as separate containers that talk to it over the API and webhooks.

**Four layers**

1. **Access.** Users reach Twenty's web UI and API. Attorneys also work in desktop Word through the add-in. Requesters use the request portal. Counterparties receive time-limited links.
2. **Extension (Twenty app).** Declares the eight legal objects, roles, validation rules, workflows, logic functions and front components. Front components are sandboxed React rendered on record pages and in settings; they add panels, actions and status. The editor is embedded through a page-layout IFRAME widget on the Contract page, not through a front component.
3. **Services (separate containers).** Editor service, Word add-in host, request portal, e-signature connector, AI extraction, migration tool. Each talks to Twenty through the API with an app token and receives webhooks.
4. **Storage.** Postgres (Twenty's database, holding records, hashes and logs) and S3-compatible blob storage (versioned files, WORM bucket for signed copies).

**Components**

- **Word add-in.** An Office.js web app, hosted by us over HTTPS, inside desktop Word. It opens a version from storage, saves back as a new Document Version, and runs compare. This is the primary redlining surface for the first release.
- **Editor service.** OnlyOffice Docs Community 9.4 or later in its own container. It appears in an Editor tab on the Contract page through Twenty's IFRAME page-layout widget, loaded with a JWT-signed config and a signed link to the file in S3; on save, it calls a logic function in our app, which writes a new Document Version. Enabled per workspace once the fidelity corpus passes.
- **Request portal.** A small web app for requesters: submit, see status, answer attorney questions. Authenticates by the customer's identity provider or magic link; no Twenty seat.
- **AI extraction.** A service that reads uploaded contracts, writes proposed field values with confidence scores, and waits for human approval.
- **Migration tool.** Reads LawVu or Lexion exports and writes Contracts, Versions and Obligations through the API, then produces the reconciliation report. MIT-licensed and public. An exporter that writes the same format back out ships alongside it, so a customer can leave as easily as they arrived.
- **Upgrade rule.** No edits to Twenty's core code; anything we need there goes upstream as a pull request. Where a need is already met by a paid Twenty tier, we license it.

## Security, compliance and trust

Trust is the main business risk: legal buyers will not load contracts into a new tool without proof of controls. These are entry requirements, not features. Each control names who supplies it.

- **Identity.** SSO through SAML 2.0, Google Workspace or Microsoft Entra ID (Twenty Organization tier). MFA enforced at the customer's identity provider. SCIM provisioning later (Twenty Enterprise).
- **Access control.** Roles down to contract type and field (Twenty custom roles, free tier). Ethical walls by matter or client (Twenty row-level permissions, Organization tier). Time-limited external links for counterparties (our services).
- **Audit.** Twenty's audit log for record-level events (Organization tier), plus our append-only log of every file view, download, export, approval, signature event and permission change, exportable for review. Whether Twenty's log records record views as well as edits is an open question; if not, record views are out of scope for the first release and we say so in the security overview.
- **Integrity.** Hashes on every version, object-locked storage for signed contracts, and a chain of custody from draft to signature.
- **Encryption.** TLS in transit, encryption at rest for Postgres and blob storage, with customer-managed keys as a later option.
- **Data residency.** Region choice per customer (US, EU, and later others), since many legal buyers require it. Each region is a separate Twenty deployment.
- **AI data handling.** No customer contracts used to train models, documented model providers, and the option to turn AI off per workspace. Twenty's own AI features run on the customer's provider keys when self-hosted.
- **Certification.** SOC 2 Type II readiness from day one, with a Type I report before the first paid enterprise customer. ISO 27001 can follow.
- **Resilience.** Daily backups, tested restores, and a stated recovery time and recovery point for each tier.

## Licensing and open-source posture

The project is open source at its core, and everything we write is MIT: the migration tool, the Twenty extension, the Word add-in and the side services. One permissive licence keeps the story simple for buyers, contributors and Twenty alike. We sell hosting, onboarding and migration services, support and compliance. Where Twenty already sells a capability we need, we license it per customer workspace instead of rebuilding it. This is a working view, not legal advice, and needs a lawyer's review before launch.

| Component | Licence | What it means for us |
| --- | --- | --- |
| Twenty core | AGPLv3 | Modifications to the hosted server must be published. We make none; anything needed goes upstream. |
| Twenty self-hosted Free tier | AGPLv3 | Includes core CRM, workflows, API, and custom roles with object-level and field-level permissions. Covers ADM-1. |
| Twenty Organization (Self-Hosted) | Commercial, per workspace | Adds SSO, row-level permissions and audit logs. Covers ADM-2, ADM-3 (record events) and ADM-4. Priced into our hosting fee. |
| Twenty Enterprise | Commercial | Adds SCIM and single-tenant isolation. Needed only for ADM-5 or very large customers. |
| ONLYOFFICE Docs Community | AGPLv3 with attribution terms | Since 9.4 (May 2026) there is no 20-connection cap and the server runs as a single process. Modified builds must carry attribution and be labelled as modified; the ONLYOFFICE name and logo are not licensed. |
| Collabora Online | MPL 2.0 source; Collabora's own builds under its subscription terms | The free CODE build is aimed at testing and small teams, so production use means building from source or buying a subscription. Fallback only. |
| Our Twenty extension, Word add-in and side services | MIT | Permissive and simple. MIT code can be combined with AGPL code, so upstreaming pieces to Twenty is still clean. The `twenty-sdk` package we build against is itself MIT, so there is no copyleft question on the bundle. |
| Migration tool and exporter | MIT | Built from scratch by us and already released under MIT. Talks to Twenty over the API, so no AGPL obligation either way. "Your data is never locked in" is part of the pitch to buyers who are leaving a closed CLM. |

**Implications**

- Revenue comes from the hosted service, migration and onboarding services, support and compliance. Everything we publish can be legally reused, forked and hosted by anyone, closed or open. What cannot be copied: the hosted service with its SOC 2 controls, the fidelity corpus (real counterparty documents held under NDA), the design-partner relationships, and partner standing with Twenty. Those are the moat, and the roadmap invests in them from phase 1.
- We chose MIT over AGPL for our own code knowingly. AGPL would have forced a hosted fork to publish its changes; we judged that protection not worth the licensing friction.
- Twenty's Organization licence cost per workspace and its seat model are needed before phase 2 commits ADM-2, ADM-3 and ADM-4 to that licence, even though our own pricing is deferred.
- Ask Twenty early whether a CLM built on its platform can be listed in its marketplace or offered as a partner product, and whether partner pricing applies to the Organization tier we resell.

## Phased roadmap

Phase 2 is the first release we can sell. Phases 1 and 2 are a medium-sized build; phase 3 holds the browser editor and the pieces that need the most human review. Durations are left open until the build plan is sized, and the split of work across AI models and people needs human review at every gate.

**Phase 1: foundation.** Twenty app with the eight objects, roles and status board (ADM-1, REP-2). Storage layer with versioning and WORM bucket. Word add-in alpha with open, save and version creation (RED-1, RED-3). Fidelity corpus assembled and round-trip test running (RED-2). Migration tool adapted to the data model with reconciliation report (MIG-1, MIG-2). SOC 2 controls started.

> **Gate 1.** The design partner's legacy repository is imported and reconciled, and its attorneys open and save real contracts through the add-in with no lost revisions.

**Phase 2: first sellable release.** Intake forms and triage (INT-1, INT-3). Template generation (DRF-1). Compare and internal-comment stripping (RED-4, RED-5). Rule-based approvals (APP-1). Docusign (SIG-1). Full-text search (REP-1). Renewal and notice alerts (OBL-1). AI extraction with review (AI-1). Twenty Organization licence live for SSO and audit (ADM-3, ADM-4).

> **Gate 2.** The design partner runs a live contract from request to signed PDF without leaving the product and Word.

**Phase 3: depth.** Browser redlining switched on after the corpus passes (RED-6). Clause library (DRF-2). Request portal, conditional forms, email, Slack and Teams intake, self-service NDAs (INT-2, INT-4, INT-5, INT-6). Ethical walls (ADM-2). Recurring obligations (OBL-2). Dashboards (RPT-1).

> **Gate 3.** Fidelity corpus passes at the stated bar on the browser editor, and a second customer is live.

**Phase 4: breadth.** Second e-signature provider (SIG-2). Deviation flagging (RED-7). Repository Q&A (AI-2). Approvals from email and Slack (APP-2). Intake reporting (INT-7). SCIM (ADM-5).

Each gate is a real-customer test, so a design-partner team should be lined up before phase 1 ends.

## Risks, open questions and assumptions

The two risks most likely to sink the product are .docx fidelity and buyer trust; both need early proof, not late polish.

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Tracked changes, comments or numbering lost on .docx round-trip | Attorneys stop trusting the tool and go back to email | Word add-in is the first redlining surface, so Word itself handles the file. A fidelity corpus of at least 50 real counterparty files from migrations, round-tripped through every path we ship, must preserve 100 percent of revisions, comments and numbered paragraphs as checked by Word's own compare. The browser editor stays off until it passes. |
| Legal buyers stall on security review | Long sales cycles, no enterprise deals | Start SOC 2 controls in phase 1; publish a security overview and data-flow diagram that names which controls come from Twenty and which from us |
| Twenty's upstream changes break our extension | Upgrade pain, slower releases | Stay in the apps layer, pin versions, run our tests against each Twenty release |
| Twenty's apps platform is young and a needed capability is missing | Feature slips or a core edit we said we would not make | Spike the front component and logic function limits in phase 1; keep a list of upstream pull requests to raise with Félix's team |
| AI extraction misses a renewal or notice date | Exactly the failure customers pay to avoid | Human review step, confidence scores per field, and reconciliation against source documents |
| Twenty Organization licence cost makes small-team pricing unworkable | Margin squeeze on the target segment | Get partner pricing before the pricing model is set; keep the Free-tier product usable without SSO or ethical walls for the smallest teams |
| AI-built code ships without enough review | Security or data-integrity bugs | Human code review and security testing on permissions, storage and signature flows |
| An incumbent or competitor reuses the MIT migration tool and extension, possibly as a closed hosted fork | The switching wedge is copied | Accept it: the pitch is no lock-in. Compete on the hosted service, SOC 2, the fidelity corpus, design-partner proof and Twenty partner standing, none of which ship in a repository |

**Open questions**

- [ ] Twenty Organization (Self-Hosted) price per workspace, seat model, and whether partner pricing is available for resale. Needed before phase 2, independent of our own pricing.
- [ ] Does Twenty's audit log record views of records, or only edits?
- [ ] Which e-signature providers do target customers use besides Docusign?
- [ ] Self-hosted option for customers, or cloud only?
- [ ] Which data regions are required at launch?
- [ ] Would Twenty partner formally or list the CLM in its marketplace?
- [ ] Pricing model: deferred until after Gate 2. Working assumption is a platform fee per workspace plus a per-attorney seat plus a one-off migration service fee; per-contract volume pricing is ruled out because migration loads thousands of contracts on day one.
- [ ] Which customer is the design partner? Questions on self-hosting, regions and e-signature providers are answered by asking them.

**Assumptions**

- The existing MIT-licensed LawVu and Lexion migration tool can be adapted to write into the data model above, and an exporter is a modest addition to it.
- Twenty's custom objects, workflows and apps SDK can carry the Contract stages and approval rules without core changes.
- Twenty's IFRAME page-layout widget is not origin-sandboxed but takes a static URL with no record context; front-component iframes and their popups are sandboxed to a null origin. Spike S2 (2026-12-04) therefore opens the browser editor in its own tab from a link, until Twenty supports templated IFRAME URLs or popups that escape the sandbox. See docs/overnight-report-2026-12-04.md.
- OnlyOffice is the default browser editor; Collabora stays the fallback if fidelity or licensing changes.

## Sources

- [Twenty docs: pricing plans and feature comparison](https://docs.twenty.com/user-guide/billing/capabilities/pricing-plans)
- [Twenty docs: apps concepts (objects, logic functions, front components, roles)](https://docs.twenty.com/developers/extend/apps/getting-started/concepts)
- [Twenty docs: SSO configuration](https://docs.twenty.com/user-guide/permissions-access/capabilities/sso-configuration)
- [Twenty docs: permissions FAQ](https://docs.twenty.com/user-guide/permissions-access/how-tos/permissions-faq)
- [ONLYOFFICE blog: Docs 9.4 release](https://onlyoffice.com/blog/2026/05/onlyoffice-docs-9-4)
