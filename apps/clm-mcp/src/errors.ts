import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';

/** Stable codes a client can branch on. `retryable` says whether the same call may succeed later. */
export type ErrorCode =
  | 'invalid_argument'
  | 'not_found'
  | 'permission_denied'
  | 'ambiguous'
  | 'incomplete_index'
  | 'rate_limited'
  | 'upstream_unavailable'
  | 'unsupported'
  | 'conflict'
  | 'stale_state'
  | 'expired'
  | 'confirmation_required'
  | 'internal';

export class AdapterError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly retryable = false,
    public readonly nextStep?: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AdapterError';
  }
}

/** What an upstream route's status means for the caller. Record content never travels in an error. */
export const fromUpstream = (
  status: number,
  body: unknown,
  path: string,
): AdapterError => {
  const b = (body ?? {}) as { error?: unknown; details?: unknown };
  const message =
    typeof b.error === 'string' ? b.error : `Upstream returned ${status}`;
  switch (true) {
    case status === 400:
      return new AdapterError(
        'invalid_argument',
        message,
        false,
        'Correct the named argument; allowed values are in details',
        b.details,
      );
    case status === 401 || status === 403:
      return new AdapterError(
        'permission_denied',
        message,
        false,
        'The signed-in member may not do this; ask a member with access, or narrow the request',
        { path },
      );
    case status === 404:
      return new AdapterError(
        'not_found',
        message,
        false,
        'The id did not resolve for this caller; search for the record by name first',
        { path },
      );
    case status === 429:
      return new AdapterError(
        'rate_limited',
        'The workspace is rate limiting requests',
        true,
        'Wait before retrying; do not build an answer from partial pages without saying so',
        { path, retryAfterSeconds: 10 },
      );
    case status === 409: {
      const code =
        (b as { code?: string }).code === 'stale_state'
          ? 'stale_state'
          : 'conflict';
      return new AdapterError(
        code,
        message,
        false,
        'Preview the decision again and show the user the new preview',
        {
          path,
          ...((b as { current?: unknown }).current
            ? { current: (b as { current?: unknown }).current }
            : {}),
        },
      );
    }
    case status === 410:
      return new AdapterError(
        'expired',
        message,
        false,
        'Preview the decision again',
        { path },
      );
    case status >= 500:
      return new AdapterError(
        'upstream_unavailable',
        'The workspace did not complete the request',
        true,
        'Retry once; if it fails again, report the failure rather than guessing',
        { path, status },
      );
    default:
      return new AdapterError('internal', message, false, undefined, {
        path,
        status,
      });
  }
};

export const errorResult = (
  error: AdapterError,
  correlationId: string,
): CallToolResult => {
  const payload = {
    error: {
      code: error.code,
      message: error.message,
      retryable: error.retryable,
      next_step: error.nextStep ?? null,
      details: error.details ?? null,
      correlation_id: correlationId,
    },
  };
  return {
    isError: true,
    content: [{ type: 'text', text: JSON.stringify(payload) }],
    structuredContent: payload,
  };
};
