# Setup

Use Node.js from `.nvmrc` and Yarn 4. Install the standalone CLI globally:

```bash
npm install -g twenty
yarn install
```

Connect to your existing Twenty workspace, or start a server using the [local-server guide](https://docs.twenty.com/developers/extend/apps/getting-started/local-server):

```bash
twenty auth login --url https://your-workspace.twenty.com --name dev
twenty app plan --create
twenty app apply --create
```

The first apply registers and installs the app. Plan before every apply; re-apply after each change (the
operating rules in `.agents/skills/develop-app` ask for apply, not a watcher). After an apply that changed
objects or fields, `yarn client:snapshot` and commit `client-schema.graphql` so CI can typecheck offline.

## Validation

- `yarn lint`, lint the project.
- `yarn typecheck`, check source and test types (`yarn client:restore` first on a fresh checkout).
- `yarn format:check`, Prettier with Twenty's settings.
- `yarn test:unit`, run unit tests.
- `yarn test`, run integration tests against a disposable workspace configured with `TWENTY_API_URL` and `TWENTY_API_KEY`.

Integration tests install and uninstall the app. Install the CLI globally or set `TWENTY_CLI` to a local executable path.
