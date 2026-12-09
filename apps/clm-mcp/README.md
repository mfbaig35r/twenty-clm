# clm-mcp

An MCP server for Twenty CLM. It gives an agent client (Claude, ChatGPT or any MCP host) ten tools over
the contract repository, each answering as the signed-in member and each honest about what it covered.

| Tool | Returns |
| --- | --- |
| `portfolio_snapshot` | Counts over everything the caller may see: by status and type, renewal windows, value per currency, clause-index state, open review items, five sample contracts |
| `resolve_counterparty` | Every Company or Person a name could mean, how each matched, its contracts and possible duplicates; single, ambiguous or none, never a pick |
| `search_contracts` | Compact contract rows with typed filters, an exact total and a cursor |
| `get_contract` | One contract with lifecycle, phase and health (with reasons), counts, the latest version's hash and index state, and optional sections |
| `search_clauses` | Clause hits with type, subject, excerpt and offsets, plus a coverage block saying how many versions the search covered |
| `get_clause_evidence` | Up to ten clauses in full with hashes, version, facts and neighbours: the only tool that returns whole clause text |
| `get_renewals` | Notice and expiry deadlines in a window, computed on the server, with the contracts that cannot be scheduled named |
| `get_obligations` | Obligations in due-date order with proposed and accepted kept apart, counts of each, and the clause each was read from |

The server holds no logic of its own. Every tool calls one of the app's routes under `/s/` with the caller's
bearer token, reshapes the answer into one envelope (`items`, `returned`, `total`, `total_kind`, `next_cursor`,
`complete`, `coverage`, `warnings`), signs cursors to the caller and the query, maps upstream refusals to stable
error codes, and logs size and timing without content. Design and requirements: `docs/private/mcp-requirements-v1.md`
(private working document); the evaluation it is measured by: `docs/private/mcp-eval-tasks.md`.

## Run it

```sh
cd apps/clm-mcp
yarn install && yarn build
```

Claude Code, Claude desktop and other stdio hosts take a server entry like this:

```json
{
  "mcpServers": {
    "twenty-clm": {
      "command": "node",
      "args": ["/path/to/twenty-clm/apps/clm-mcp/dist/index.js"],
      "env": {
        "TWENTY_URL": "http://localhost:2020",
        "TWENTY_EMAIL": "you@workspace.example",
        "TWENTY_PASSWORD": "..."
      }
    }
  }
}
```

**Identity.** With `TWENTY_EMAIL` and `TWENTY_PASSWORD` the adapter signs the member in through Twenty's own
login mutations and refreshes the 30-minute access token itself, so every route runs with that member's role.
`TWENTY_TOKEN` takes a token as is: a member access token behaves the same; a workspace API key does not, because
Twenty gives a key-triggered run no person and the routes then run with the app's role (and refuse keys unless
the workspace sets `ROUTES_ACCEPT_API_KEYS`). Optional: `CLM_MCP_CURSOR_SECRET` (cursors survive a restart),
`CLM_MCP_TIMEOUT_MS` (upstream timeout, default 25000).

## Check it

```sh
yarn typecheck && yarn lint && yarn format:check && yarn test   # in-memory protocol tests; the tool contract is a snapshot
TWENTY_URL=http://localhost:2020 TWENTY_EMAIL=... TWENTY_PASSWORD=... node ../../infra/mcp-smoke.mjs
```

The smoke script drives the built server over stdio through the Phase 1 research tasks and prints bytes and
milliseconds per call. A change to a tool's name, description, schema or annotations fails the snapshot test
until the snapshot is updated on purpose.
