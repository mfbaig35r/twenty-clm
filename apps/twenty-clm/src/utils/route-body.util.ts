/**
 * A route-triggered function receives { body } over HTTP, but `twenty app exec --payload`
 * hands the payload to the handler directly. Accept both so the same function is testable from the CLI.
 */
export const routeBody = <T extends object>(event: unknown): T => {
  const maybe = event as { body?: unknown } | null;

  if (
    maybe &&
    typeof maybe === 'object' &&
    'body' in maybe &&
    maybe.body &&
    typeof maybe.body === 'object'
  ) {
    return maybe.body as T;
  }

  return (event ?? {}) as T;
};
