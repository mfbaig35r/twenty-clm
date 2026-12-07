# Twenty CLM, the app

The Twenty app that is the product: objects, logic functions, front components, page layouts, views, workflows,
the application role and the manifest (`src/application-config.ts`). The repository README one level up
(`../../README.md`) explains the whole thing, how to run it and what v1 claims; `../../docs/` holds the design,
security and evaluation notes.

Day to day:

```sh
yarn client:restore        # typed client from the committed schema snapshot (no Twenty needed)
yarn typecheck && yarn lint && yarn format:check && yarn test:unit
twenty app plan            # against the saved remote; then
twenty app apply
yarn client:snapshot       # after an apply that changed objects or fields; commit client-schema.graphql
```

Integration tests run against the disposable test instance; see "Tests and checks" in the repository README.
