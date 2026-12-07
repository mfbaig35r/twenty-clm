import { useEffect, useState } from 'react';

/**
 * Width of the widget this component renders in. Front components run in a sandbox where
 * document.body is the widget box, and ResizeObserver on it is supported.
 */
export const useWidgetWidth = (): number => {
  const [width, setWidth] = useState<number>(() =>
    typeof document === 'undefined' ? 1024 : document.body.clientWidth || 1024,
  );

  useEffect(() => {
    if (
      typeof document === 'undefined' ||
      typeof ResizeObserver === 'undefined'
    )
      return;
    const observer = new ResizeObserver(() =>
      setWidth(document.body.clientWidth || 1024),
    );
    observer.observe(document.body);
    setWidth(document.body.clientWidth || 1024);
    return () => observer.disconnect();
  }, []);

  return width;
};
