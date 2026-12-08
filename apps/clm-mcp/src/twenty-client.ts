import { AdapterError, fromUpstream } from './errors.ts';

export type TwentyClient = {
  /** POST a JSON body to one of the app's routes under /s/ as the caller. */
  call: (path: string, body: unknown) => Promise<unknown>;
  /** A stable, content-free identifier of the caller for cursors and logs. */
  principal: () => Promise<string>;
};

export type TwentyClientOptions = {
  baseUrl: string;
  token: () => Promise<string>;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  /** Milliseconds to wait before the single retry a transient failure gets; jittered. */
  retryDelayMs?: number;
  principalHash: (token: string) => string;
};

const DEFAULT_TIMEOUT_MS = 25_000;
const RETRYABLE = new Set([429, 500, 502, 503, 504]);

/**
 * The only way the adapter reaches Twenty: the caller's own bearer, the app's routes, a bounded timeout under
 * the host's tool budget, and one jittered retry for a transient failure. Every route here is a read, so a
 * retry can never duplicate a write.
 */
export const createTwentyClient = (
  options: TwentyClientOptions,
): TwentyClient => {
  const base = options.baseUrl.replace(/\/$/, '');
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const retryDelay = options.retryDelayMs ?? 400;

  const once = async (
    path: string,
    body: unknown,
  ): Promise<{ status: number; json: unknown }> => {
    const token = await options.token();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(`${base}/s/${path}`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify(body ?? {}),
        signal: controller.signal,
      });
      const text = await response.text();
      let json: unknown = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = { error: 'Upstream answered with a body that is not JSON' };
      }
      return { status: response.status, json };
    } catch (error) {
      const aborted = (error as { name?: string }).name === 'AbortError';
      throw new AdapterError(
        'upstream_unavailable',
        aborted
          ? `The workspace did not answer within ${timeoutMs / 1000} seconds`
          : 'The workspace could not be reached',
        true,
        'Retry once; if it fails again, report the failure rather than guessing',
        { path, cause: aborted ? 'timeout' : 'network' },
      );
    } finally {
      clearTimeout(timer);
    }
  };

  const call = async (path: string, body: unknown): Promise<unknown> => {
    let attempt: { status: number; json: unknown };
    try {
      attempt = await once(path, body);
    } catch (error) {
      await sleep(retryDelay);
      attempt = await once(path, body);
    }
    if (RETRYABLE.has(attempt.status)) {
      await sleep(retryDelay);
      attempt = await once(path, body);
    }
    if (attempt.status >= 200 && attempt.status < 300) return attempt.json;
    throw fromUpstream(attempt.status, attempt.json, path);
  };

  return {
    call,
    principal: async () => options.principalHash(await options.token()),
  };
};

const sleep = (ms: number) =>
  new Promise((r) => setTimeout(r, ms + Math.floor(Math.random() * ms)));
