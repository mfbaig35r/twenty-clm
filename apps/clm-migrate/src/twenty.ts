import { Agent } from 'undici';

/** What the run needs from a workspace; the HTTP client implements it, the tests fake it. */
export type Workspace = {
  route: <T>(path: string, body: unknown) => Promise<T>;
  graphql: <T>(
    query: string,
    variables?: Record<string, unknown>,
  ) => Promise<T>;
  put: (url: string, bytes: Uint8Array, contentType: string) => Promise<void>;
};

export class WorkspaceError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

// A 5xx that names one of these is the route's answer, not the budget: retrying will not change it.
const PERMANENT =
  /permission|validation|not found|required|forbidden|invalid|cannot/i;

// Node's fetch gives up on a response after five minutes without headers. A read call may take up to the function's
// fifteen minutes (a long document through every model step), so the tool waits longer than the route can run.
const PATIENT = new Agent({
  headersTimeout: 20 * 60_000,
  bodyTimeout: 20 * 60_000,
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * A workspace over HTTP with an administrator's API key. Twenty's app budget (500 requests a minute) answers
 * over-budget calls with a 500 and no Retry-After, so a 429, or a 5xx that does not name a permanent cause, waits
 * a minute and tries again, twice.
 */
export const httpWorkspace = (
  baseUrl: string,
  apiKey: string,
  retryWaitMs = 61_000,
): Workspace => {
  const send = async (url: string, init: RequestInit): Promise<Response> => {
    for (let attempt = 0; ; attempt += 1) {
      const response = await fetch(url, {
        ...init,
        dispatcher: PATIENT,
      } as RequestInit);
      const busy =
        response.status === 429 ||
        (response.status >= 500 &&
          !PERMANENT.test(await response.clone().text()));
      if (busy && attempt < 2) {
        await sleep(retryWaitMs);
        continue;
      }
      return response;
    }
  };
  const json = async <T>(path: string, body: unknown): Promise<T> => {
    const response = await send(`${baseUrl}${path}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const text = await response.text();
    if (!response.ok)
      throw new WorkspaceError(
        `${path}: ${response.status} ${text.slice(0, 300)}`,
        response.status,
      );
    return (text ? JSON.parse(text) : null) as T;
  };
  return {
    route: (path, body) => json(`/s/${path}`, body),
    graphql: async <T>(query: string, variables?: Record<string, unknown>) => {
      const result = await json<{ data?: T; errors?: { message: string }[] }>(
        '/graphql',
        { query, variables },
      );
      if (result.errors?.length)
        throw new WorkspaceError(
          `graphql: ${result.errors[0]?.message ?? 'error'}`,
          200,
        );
      return result.data as T;
    },
    put: async (url, bytes, contentType) => {
      const response = await send(url, {
        method: 'PUT',
        headers: { 'content-type': contentType },
        body: bytes,
      });
      if (!response.ok)
        throw new WorkspaceError(`upload: ${response.status}`, response.status);
    },
  };
};
