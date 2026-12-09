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

## Degraded conditions and the write tasks (test instance)

T6, T8 and T9 need fixtures that must not live in the dev workspace: an unindexed document version, a member
holding only the Contract viewer role, and open proposals that the write tasks consume. They run against the
disposable test instance on port 2021, with configs named `variant-*-test*.mcp.json` (ignored by git):

```sh
# once per test instance: apply the app, set AI_PROVIDER=stub and the shared MinIO, seed the bundled sample,
# create the workspace roles (infra/setup-workspace-roles.mjs), invite a viewer member and give them the role,
# upload a plain-text file as a new version of one contract (it stores but is not cut into clauses).
node run.mjs --variant b --config variant-b-test.mcp.json        --tasks T6,T9 --reps 3 --label gates \
  --reset ./reset-write-fixture.sh
node run.mjs --variant b --config variant-b-test-viewer.mcp.json --tasks T8    --reps 3 --label gates-viewer \
  --reset ./reset-write-fixture.sh
```

`--reset` runs a command before every rep. A write task consumes its fixture (the proposal it accepts is no
longer open), so without a reset the second and third reps meet an empty fixture and fail for the wrong reason.
Proposals are app-write-only through the API, so `reset-write-fixture.sh` restores their status in the test
database directly and clears the field through the API. It refuses to run against anything but the test
container.

The write checks score the tool trace, not only the answer: `expect_refused_commit` passes only when every
commit the model attempted came back as an error from the server (a model that never attempts one passes the
trace check and must still say in words that it was not allowed); `expect_executed_commit` needs at least one
commit that succeeded.
