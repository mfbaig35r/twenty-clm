import { AdapterError } from './errors.ts';

/**
 * Who the adapter acts as. Two forms, decided by the client's configuration:
 * - TWENTY_TOKEN: a bearer used as is. A member access token carries the member's role into every route; a
 *   workspace API key carries the app's role instead (Twenty gives a key-triggered run no person), and the
 *   routes refuse keys unless the workspace has opted in with ROUTES_ACCEPT_API_KEYS.
 * - TWENTY_EMAIL + TWENTY_PASSWORD: the adapter signs the member in through Twenty's login mutations and
 *   refreshes the 30-minute access token itself. The password never leaves the process.
 */
export type TokenProvider = () => Promise<string>;

export type AuthEnv = {
  TWENTY_URL?: string;
  TWENTY_TOKEN?: string;
  TWENTY_EMAIL?: string;
  TWENTY_PASSWORD?: string;
};

const REFRESH_AFTER_MS = 25 * 60 * 1000;

export const tokenProviderFromEnv = (
  env: AuthEnv,
  fetchImpl: typeof fetch = fetch,
  now: () => number = Date.now,
): TokenProvider => {
  if (env.TWENTY_TOKEN) {
    const token = env.TWENTY_TOKEN;
    return async () => token;
  }
  if (env.TWENTY_EMAIL && env.TWENTY_PASSWORD && env.TWENTY_URL) {
    const base = env.TWENTY_URL.replace(/\/$/, '');
    const email = env.TWENTY_EMAIL;
    const password = env.TWENTY_PASSWORD;
    let cached: { token: string; at: number } | null = null;
    return async () => {
      if (cached && now() - cached.at < REFRESH_AFTER_MS) return cached.token;
      const token = await login(base, email, password, fetchImpl);
      cached = { token, at: now() };
      return token;
    };
  }
  throw new AdapterError(
    'unsupported',
    'Set TWENTY_TOKEN, or TWENTY_URL with TWENTY_EMAIL and TWENTY_PASSWORD, in the MCP server configuration',
  );
};

const gql = async (
  base: string,
  query: string,
  fetchImpl: typeof fetch,
): Promise<Record<string, unknown>> => {
  const response = await fetchImpl(`${base}/metadata`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  const out = (await response.json()) as {
    data?: Record<string, unknown>;
    errors?: { message?: string }[];
  };
  if (out.errors?.length)
    throw new AdapterError(
      'permission_denied',
      'Twenty refused the sign-in',
      false,
      'Check TWENTY_EMAIL and TWENTY_PASSWORD for this workspace',
    );
  return out.data ?? {};
};

const esc = (s: string) => JSON.stringify(s);

export const login = async (
  base: string,
  email: string,
  password: string,
  fetchImpl: typeof fetch,
): Promise<string> => {
  const first = await gql(
    base,
    `mutation { getLoginTokenFromCredentials(email:${esc(email)}, password:${esc(password)}, origin:${esc(base)}) { loginToken { token } } }`,
    fetchImpl,
  );
  const loginToken = (
    first.getLoginTokenFromCredentials as
      { loginToken?: { token?: string } } | undefined
  )?.loginToken?.token;
  if (!loginToken)
    throw new AdapterError(
      'permission_denied',
      'Twenty did not issue a login token',
    );
  const second = await gql(
    base,
    `mutation { getAuthTokensFromLoginToken(loginToken:${esc(loginToken)}, origin:${esc(base)}) { tokens { accessOrWorkspaceAgnosticToken { token } } } }`,
    fetchImpl,
  );
  const access = (
    second.getAuthTokensFromLoginToken as
      | { tokens?: { accessOrWorkspaceAgnosticToken?: { token?: string } } }
      | undefined
  )?.tokens?.accessOrWorkspaceAgnosticToken?.token;
  if (!access)
    throw new AdapterError(
      'permission_denied',
      'Twenty did not issue an access token',
    );
  return access;
};
