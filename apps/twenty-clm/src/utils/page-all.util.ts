/** Twenty serves at most 200 rows per query whatever `first` asks for; lists that can be longer walk the cursor. */
export const PAGE = 200;
export const PAGE_INFO = { hasNextPage: true, endCursor: true } as const;

type Connection =
  | {
      edges?: readonly unknown[] | null;
      pageInfo?: {
        hasNextPage?: boolean | null;
        endCursor?: string | null;
      } | null;
    }
  | null
  | undefined;
type Edges<C extends Connection> = NonNullable<NonNullable<C>['edges']>;

/** Every edge of a connection, page after page, typed exactly as the query's own edges (`edges[].node`). */
export const pageAll = async <C extends Connection>(
  fetchPage: (after: string | undefined) => Promise<C>,
): Promise<Edges<C>> => {
  const edges: unknown[] = [];
  let after: string | undefined;
  for (let guard = 0; guard < 100; guard += 1) {
    const page = await fetchPage(after);
    edges.push(...(page?.edges ?? []));
    if (!page?.pageInfo?.hasNextPage || !page.pageInfo.endCursor) break;
    after = page.pageInfo.endCursor;
  }
  return edges as Edges<C>;
};
