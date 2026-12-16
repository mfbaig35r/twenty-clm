import { posix } from 'node:path';

/**
 * A provisional contract name from a file name: extension, "Copy of" and download suffixes dropped, underscores
 * read as spaces. The parties and digest passes propose a better title once the document is read.
 */
export const contractTitle = (relativePath: string): string => {
  const base = posix.basename(relativePath, posix.extname(relativePath));
  const title = base
    .replace(/^copy of\s+/i, '')
    .replace(/\s*\(\d+\)$/, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return (title || base).slice(0, 120);
};
