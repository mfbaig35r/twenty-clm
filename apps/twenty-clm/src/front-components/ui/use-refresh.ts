import { useCallback, useEffect, useRef, useState } from 'react';

export type RefreshState<T> = {
  /** Null until the first load for the current deps has resolved. */
  data: T | null;
  error: string | null;
  /** True while a request is in flight, including a manual refresh over data already shown. */
  loading: boolean;
  refresh: () => Promise<void>;
};

/**
 * Loads a panel's data and reloads it on demand. Each request takes a ticket; a response whose ticket
 * is no longer the newest is dropped, so a slow first load never paints over a later refresh, and the
 * previous record's data never lands in a panel that has moved on to another record.
 * Pass `null` as the loader while there is nothing to load yet (no record selected).
 */
export const useRefresh = <T>(
  load: (() => Promise<T>) | null,
  deps: readonly unknown[],
): RefreshState<T> => {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const ticket = useRef(0);

  // The loader closes over the deps the caller names, so the callback follows them, not the function identity.
  const refresh = useCallback(async () => {
    // Taking a ticket even with nothing to load retires any request still in flight for the previous subject.
    const own = ++ticket.current;
    if (load === null) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const result = await load();
      if (own !== ticket.current) return;
      setData(result);
      setError(null);
    } catch (loadError) {
      if (own !== ticket.current) return;
      setError((loadError as Error).message);
    } finally {
      if (own === ticket.current) setLoading(false);
    }
  }, deps);

  useEffect(() => {
    // New deps mean a new subject: forget what was shown for the old one before loading.
    setData(null);
    setError(null);
    void refresh();
  }, [refresh]);

  return { data, error, loading, refresh };
};
