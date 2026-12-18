/**
 * What went wrong, in the route's own words: the `error` (or first of `messages`) a route answered with, rather
 * than "Request to … failed with status 422". Falls back to the error's message.
 */
export const routeErrorMessage = (error: unknown): string => {
  const body = (error as { body?: unknown } | null)?.body;
  const parsed =
    typeof body === 'string'
      ? (() => {
          try {
            return JSON.parse(body) as unknown;
          } catch {
            return body;
          }
        })()
      : body;
  if (parsed && typeof parsed === 'object') {
    const { error: message, messages } = parsed as {
      error?: unknown;
      messages?: unknown;
    };
    if (typeof message === 'string' && message) return message;
    if (Array.isArray(messages) && typeof messages[0] === 'string')
      return messages[0];
  }
  if (typeof parsed === 'string' && parsed.trim())
    return parsed.trim().slice(0, 300);
  return error instanceof Error ? error.message : String(error);
};
