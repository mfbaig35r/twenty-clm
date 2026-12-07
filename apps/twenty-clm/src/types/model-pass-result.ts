/**
 * What a model pass over one document version can come back with. `off`: no model is configured. `not-found`:
 * no such version. `no-clauses`: the version has not been cut yet. `not-latest`: a newer version of the contract
 * exists and the pass only runs on the latest. `done` carries the pass's own result.
 */
export type ModelPassResult<T> =
  | { status: 'off' | 'not-found' | 'no-clauses' | 'not-latest' }
  | ({ status: 'done' } & T);
