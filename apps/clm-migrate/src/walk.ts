import { lstat, readdir } from 'node:fs/promises';
import { join, posix } from 'node:path';

import { type FoundFile } from './types.ts';

/** Every file under the root, depth first, sorted by path. Symbolic links are listed, not followed. */
export const walk = async (root: string): Promise<FoundFile[]> => {
  const found: FoundFile[] = [];
  const visit = async (dir: string, rel: string) => {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const absolutePath = join(dir, entry.name);
      const relativePath = rel ? posix.join(rel, entry.name) : entry.name;
      if (entry.isDirectory()) {
        await visit(absolutePath, relativePath);
        continue;
      }
      const stats = await lstat(absolutePath);
      found.push({
        relativePath,
        absolutePath,
        size: stats.size,
        isSymbolicLink: stats.isSymbolicLink(),
      });
    }
  };
  await visit(root, '');
  return found.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
};
