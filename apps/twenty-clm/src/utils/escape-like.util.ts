/** A user-supplied string inside an ILIKE pattern: the wildcard characters mean themselves. */
export const escapeLike = (value: string): string =>
  value.replace(/[\\%_]/g, (c) => `\\${c}`);
