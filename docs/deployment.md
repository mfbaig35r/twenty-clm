# Deployment

How to run Twenty CLM for a real workspace. The local stack in the README is the same shape with everything
on one laptop; this is what changes when it is not.

## The pieces

| Piece | Production choice | Notes |
| --- | --- | --- |
| Twenty | Self-hosted, following Twenty's own docker compose guide, or Twenty Cloud | Organization licence for SSO and the audit log when the customer needs them |
| The app | Deployed privately to that Twenty server as a tarball | `twenty app publish --private`; not on the public marketplace |
| Object storage | S3, Cloudflare R2, or MinIO you operate | Two buckets: one versioned, one object-locked |
| OnlyOffice Docs | Your own container behind HTTPS, or OnlyOffice's hosted Docs | JWT on, secret shared with the app |
| Word add-in | Static hosting over HTTPS | Sideloaded to pilot users; AppSource later |

Nothing else. There is no separate application server: every server-side step is a Twenty logic function.

## Twenty

Follow Twenty's self-hosting guide for the server, worker, Postgres and Redis. Two things the app needs from it:

- The server must be reachable by the OnlyOffice container at the URL you put in `EDITOR_CALLBACK_BASE_URL`,
  because OnlyOffice posts saved documents back to the app's callback route.
- The manifest ships no environment values: storage endpoints empty (AWS), credentials empty and required,
  OnlyOffice and the callback base empty. Everything is set under Settings > Apps > Twenty CLM > Setup, or with
  `node infra/set-app-variables.mjs KEY=value` against your server. Nothing in `application-config.ts` needs
  editing per deployment.

## Storage

Create two buckets and give the app a key that can read and write both:

| Bucket | Setting | Why |
| --- | --- | --- |
| versions (`S3_BUCKET_VERSIONS`) | versioning enabled | every upload, save and export is a new object; nothing is overwritten |
| signed (`S3_BUCKET_SIGNED`) | object lock enabled, default retention COMPLIANCE, as many years as the customer's retention policy says | executed contracts and the daily audit-log exports cannot be altered or deleted, by anyone, until retention ends |

`infra/minio-init.mjs` shows the exact calls for MinIO (seven years in the dev setup). On AWS, object lock has to
be chosen when the bucket is created. On R2, enable object lock through the dashboard.

Presigned URLs are signed for the public endpoint and followed by browsers and by the OnlyOffice server, so
`S3_ENDPOINT_PUBLIC` must be reachable from both. Leave both endpoint variables empty on AWS.

The app's health check (Settings > Apps > Twenty CLM) verifies that the buckets exist, that versioning is on and
that object lock is on, and says which is missing.

## OnlyOffice

Run `onlyoffice/documentserver` behind HTTPS with:

```
JWT_ENABLED=true
JWT_SECRET=<long random secret, the same value as ONLYOFFICE_JWT_SECRET>
JWT_IN_BODY=true
JWT_HEADER=X-OnlyOffice-Token
```

The header name matters: with the default `Authorization`, OnlyOffice sends a Bearer header when it fetches
the document from the presigned URL, and S3 rejects a presigned request that also carries an Authorization
header. Mount `services/editor-shell/shell.html` at
`/var/www/onlyoffice/documentserver/web-apps/apps/clm/shell.html` as the compose file does; see that folder's
README for the two caching gotchas when you change the page.

Community Edition carries no connection cap from 9.4, which is the version this was built against.

## Installing the app

On a machine with the Twenty CLI and this repository:

```sh
twenty auth login --url https://twenty.example.com --name production
cd apps/twenty-clm && yarn
twenty app publish --private --remote production
```

Then, as a workspace admin in Twenty, install it from the share link the publish prints, and fill in the
**Setup** tab under Settings > Apps > Twenty CLM. It groups every variable below with its explanation; secrets
are write-only. The admin's own role needs the Workspace Apps settings permission.

## Variables

| Variable | Set it to |
| --- | --- |
| `S3_ENDPOINT_INTERNAL`, `S3_ENDPOINT_PUBLIC` | empty on AWS; your endpoint otherwise |
| `S3_REGION` | the bucket region |
| `S3_BUCKET_VERSIONS`, `S3_BUCKET_SIGNED` | the two buckets above |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | a key limited to those two buckets |
| `ONLYOFFICE_PUBLIC_URL`, `ONLYOFFICE_INTERNAL_URL` | the document server, as browsers and as Twenty reach it |
| `ONLYOFFICE_JWT_SECRET` | the same value as the container's `JWT_SECRET` |
| `EDITOR_CALLBACK_BASE_URL` | your Twenty URL as the OnlyOffice container reaches it |
| `EVENT_LOG_SIGNING_SECRET` | a long random secret of its own (it falls back to the OnlyOffice secret if empty) |
| `ALERT_LEAD_DAYS` | how far ahead the renewal sweep looks; 90 by default |
| `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY` | `off` until the customer has chosen a provider; see the security overview |
| `INTAKE_WEBHOOK_SECRET` | a long random secret shared with the inbound email provider or adapter; see Email intake below |
| `NDA_SELF_SERVICE_MAX_VALUE` | the value at or under which a new NDA request is drafted and sent for approval automatically; 25000 by default |
| `ROUTES_ACCEPT_API_KEYS` | leave empty in production |

## Email intake

Point the inbound email provider (Postmark, SendGrid Inbound Parse, Mailgun, or a small adapter in front of
your mail system) at

```
POST <the URL shown under Settings > Apps > Twenty CLM > Setup > Intake, built by the server from its own route base>
```

with a JSON body of `{ "from", "subject", "text" }` (or `html`) and an `X-CLM-Signature` header holding the
HMAC-SHA256 hex digest, under `INTAKE_WEBHOOK_SECRET`, of the workspace id, a newline, and the raw body
(`<workspaceId>\n<raw body>`). A digest of the body alone is accepted only when the workspace id travels inside
the signed body as `metadata.twentyWorkspaceId`, never with a bare query-string id. The registration id is on the
app in `findManyApplications`; the workspace id on `currentWorkspace`. Each email becomes a contract request named
after the subject, typed by its words; a company the workspace knows at exactly the sender's domain is named in
the request as a possible counterparty for a person to confirm, never linked on the strength of a From header.
Routing, and for NDAs under the cap drafting and approval, follow automatically.

## After install

```sh
TWENTY_URL=https://twenty.example.com TWENTY_TOKEN=<admin token> node infra/setup-workspace-roles.mjs
```

creates the four CLM roles (Attorney, Approver, Legal Ops, Contract viewer); assign them to members in
Settings > Roles. Then open a contract, upload a document, open it in the editor, and run
`node infra/security-matrix.mjs` against the workspace before any customer data goes in.

The two scheduled functions start on install: the renewal sweep at 06:00 and the audit-log export at 07:00,
server time, spread by up to an hour.

## Upgrades

Publish again with the same `universalIdentifier`; workspaces with auto-upgrade on pick it up, the others see
the upgrade in their settings. Metadata changes are additive by design; a change that would drop a field or
object is reported as destructive by `twenty app plan` and should be reviewed before applying.

## Backups

Twenty's Postgres holds the records; the buckets hold the files. Back up Postgres on Twenty's schedule. The
versions bucket needs no backup beyond versioning and your provider's durability, but do replicate it if the
customer requires a second region. The signed bucket cannot lose data within its retention period by
construction; replicate it too if the policy says so. The daily audit-log export means the chain can be
re-verified from the bucket alone, without the database.
