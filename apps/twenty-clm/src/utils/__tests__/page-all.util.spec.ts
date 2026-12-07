import { describe, expect, it } from 'vitest';

import { MAX_PAGES, pageAll } from 'src/utils/page-all.util';

type Edge = { node: { id: string } };
const pages = (
  ...sizes: number[]
): ((after: string | undefined) => Promise<{
  edges: Edge[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
}>) => {
  const seen: (string | undefined)[] = [];
  return async (after) => {
    seen.push(after);
    const index = after ? Number(after.replace('cursor-', '')) : 0;
    const edges = Array.from({ length: sizes[index] ?? 0 }, (_, i) => ({
      node: { id: `${index}-${i}` },
    }));
    const hasNextPage = index < sizes.length - 1;
    return {
      edges,
      pageInfo: {
        hasNextPage,
        endCursor: hasNextPage ? `cursor-${index + 1}` : null,
      },
    };
  };
};

describe('pageAll', () => {
  it('walks the cursor and concatenates every page in order', async () => {
    const edges = await pageAll(pages(2, 2, 1));
    expect(edges.map((e) => e.node.id)).toEqual([
      '0-0',
      '0-1',
      '1-0',
      '1-1',
      '2-0',
    ]);
  });

  it('stops when the connection says there is no next page, or gives no cursor', async () => {
    expect(await pageAll(pages(3))).toHaveLength(3);
    const noCursor = await pageAll(async () => ({
      edges: [{ node: { id: 'x' } }],
      pageInfo: { hasNextPage: true, endCursor: null },
    }));
    expect(noCursor).toHaveLength(1);
    expect(await pageAll(async () => null)).toEqual([]);
  });

  it('throws instead of returning a truncated list when the cursor never ends', async () => {
    let calls = 0;
    const endless = async (after: string | undefined) => {
      calls += 1;
      return {
        edges: [{ node: { id: after ?? 'start' } }],
        pageInfo: { hasNextPage: true, endCursor: `c${calls}` },
      };
    };
    await expect(pageAll(endless)).rejects.toThrow(/pages/);
    expect(calls).toBe(MAX_PAGES);
  });
});
