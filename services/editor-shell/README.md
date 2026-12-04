# editor-shell

One static page, `shell.html`, that mounts the OnlyOffice editor from a signed config carried in the URL fragment.
It is served from the OnlyOffice origin (mounted into the document server container by `infra/docker-compose.yml`),
so the editor's own same-origin requests work and nothing is sandboxed.

Why it exists: Twenty sandboxes front-component iframes and their popups to a `null` origin, and page-layout
IFRAME widgets have static URLs with no record context. Until Twenty supports templated IFRAME URLs or
`allow-popups-to-escape-sandbox`, the Editor tab hands out a link to this page instead of embedding it.

The link is produced by the app's `editor-session` route (`standaloneUrl`). The fragment is never sent to a server.
