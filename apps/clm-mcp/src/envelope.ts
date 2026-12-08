/**
 * The app's routes answer in camelCase, as the rest of the repository does. The wire contract of this surface
 * is snake_case, so the model reads one convention everywhere. Keys only; values, including ids and clause
 * text, are never touched.
 */
export const snakeKey = (key: string): string =>
  key
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1_$2')
    .toLowerCase();

export const toSnakeKeys = <T>(value: T): T => {
  if (Array.isArray(value)) return value.map((v) => toSnakeKeys(v)) as T;
  if (
    value &&
    typeof value === 'object' &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>))
      out[snakeKey(k)] = toSnakeKeys(v);
    return out as T;
  }
  return value;
};

/** Removes keys set to undefined so they do not appear as nulls on the wire. */
export const compact = <T extends Record<string, unknown>>(obj: T): T =>
  Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== undefined),
  ) as T;
