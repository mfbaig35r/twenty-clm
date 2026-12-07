import { classifyGraphqlError } from 'src/utils/assert-caller-can-update.util';

/**
 * For a single-record query: a missing record becomes the given empty value; a rate limit, an auth error or a
 * network failure is rethrown, so a caller never reads an outage as "not found" (and a backfill never skips a
 * version for good because Twenty was busy for a second).
 */
export const notFoundAs = <T>(error: unknown, value: T): T => {
  if (classifyGraphqlError(error) === 'not-found') return value;
  throw error;
};
