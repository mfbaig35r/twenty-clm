# editor-shell

One static page, `shell.html`, that mounts the OnlyOffice editor from a signed config carried in the URL fragment.
It is served from the OnlyOffice origin (mounted into the document server container by `infra/docker-compose.yml`),
so the editor's own same-origin requests work and nothing is sandboxed.

Why it exists: Twenty sandboxes front-component iframes and their popups to a `null` origin, and page-layout
IFRAME widgets have static URLs with no record context. Until Twenty supports templated IFRAME URLs or
`allow-popups-to-escape-sandbox`, the Editor tab hands out a link to this page instead of embedding it.

The link is produced by the app's `editor-session` route (`standaloneUrl`). The fragment is never sent to a server.

## Compare (RED-4)

The `editor-session` route puts the contract's other `.docx` versions in the fragment as `compareCandidates`,
each presigned for the document server and signed as a compare request. When the user picks Collaboration →
Compare → Document from storage, the shell answers the editor's `onRequestSelectDocument` (or the older
`onRequestCompareFile`) with the chosen version via `setRequestedDocument` / `setRevisedFile`. The page also
exposes `window.clmCompare.compareWith(index)` so a test can drive it without the picker.

## Deploying a change to shell.html

- The file is bind-mounted read-only into the container. A container created before the mount line existed
  does not have it: run `docker compose up -d --force-recreate onlyoffice` once.
- nginx in the document server has `gzip_static on` and serves a precompressed `shell.html.gz` next to the file
  when one exists. After changing the page, delete the stale `.gz` inside the container (or recreate it):
  `docker exec clm-onlyoffice rm -f /var/www/onlyoffice/documentserver/web-apps/apps/clm/shell.html.gz`.
- Unversioned `/web-apps/apps/...` URLs redirect to a versioned path with a one-year immutable cache header, so
  check with `curl -L --compressed`, and hard-reload the browser.
