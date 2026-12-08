# MCP evaluation harness

Compares two MCP surfaces over the same workspace by driving Claude Code non-interactively through the tasks
in `tasks.json` and scoring the answers against `docs/private/mcp-eval-expected.json`.

```sh
cp variant-a.mcp.example.json variant-a.mcp.json   # Twenty's own /mcp, with a bearer
cp variant-b.mcp.example.json variant-b.mcp.json   # the clm-mcp adapter, with a member sign-in
node ../mcp-eval-freeze.mjs                          # expected sets from the live corpus
node run.mjs --catalog a --label pilot               # tokens to connect, no task
node run.mjs --variant b --tasks T2 --reps 1 --label pilot
node run.mjs --variant a --reps 3 --label matrix     # all tasks
node run.mjs --variant a --rescore --label matrix    # after editing tasks.json checks
node summarise.mjs --label matrix --md ../../docs/private/mcp-eval-results-table.md
```

Each run is restricted to the MCP surface under test plus the host's tool search; built-in tools are off, so the
harness measures the surface, not Claude Code. Runs land in `runs/<label>/` as JSON (answer, tool trace with
result bytes, usage, cost, timing, score) and are ignored by git, as are the two configs, which carry credentials.
