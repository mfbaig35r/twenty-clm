/** Twenty serves at most 200 rows per query whatever `first` asks for; lists that can be longer walk the cursor. */
export const PAGE = 200;
export const PAGE_INFO = { hasNextPage: true, endCursor: true } as const;
/** Pages walked before giving up: 20,000 rows is far beyond any list the app reads, so reaching it means a cursor that never ends. */
export const MAX_PAGES = 100;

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

/**
 * Every edge of a connection, page after page, typed exactly as the query's own edges (`edges[].node`).
 * Throws rather than returning a silently truncated list when the cursor is still open after MAX_PAGES.
 */
export const pageAll = async <C extends Connection>(
  fetchPage: (after: string | undefined) => Promise<C>,
): Promise<Edges<C>> => {
  const edges: unknown[] = [];
  let after: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await fetchPage(after);
    edges.push(...(result?.edges ?? []));
    if (!result?.pageInfo?.hasNextPage || !result.pageInfo.endCursor)
      return edges as Edges<C>;
    after = result.pageInfo.endCursor;
  }
  throw new Error(
    `pageAll stopped after ${MAX_PAGES} pages (${edges.length} rows) with more to read; the list is too long to walk in one call`,
  );
};
