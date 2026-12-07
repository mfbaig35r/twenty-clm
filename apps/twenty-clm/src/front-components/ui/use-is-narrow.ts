import { useEffect, useState } from 'react';

import { NARROW_PANEL_WIDTH } from 'src/front-components/ui/layout-constants';

type Listener = (width: number) => void;

const listeners = new Set<Listener>();
let observer: ResizeObserver | null = null;
let lastWidth: number | null = null;

/**
 * In the front component sandbox document.body is the widget box, so its width is the panel's width.
 * One ResizeObserver serves every subscriber; it is created on the first subscription, never at import
 * time, because entity files are also evaluated during manifest extraction where there is no DOM.
 */
const subscribe = (listener: Listener): (() => void) => {
  listeners.add(listener);
  if (
    observer === null &&
    typeof document !== 'undefined' &&
    typeof ResizeObserver !== 'undefined'
  ) {
    observer = new ResizeObserver(() => {
      lastWidth = document.body.clientWidth;
      listeners.forEach((notify) => notify(lastWidth ?? 0));
    });
    observer.observe(document.body);
    lastWidth = document.body.clientWidth;
  }
  if (lastWidth !== null) listener(lastWidth);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && observer !== null) {
      observer.disconnect();
      observer = null;
    }
  };
};

/**
 * Whether the widget is narrower than the breakpoint. Wide until the first measurement arrives, so a
 * panel never flashes its stacked layout on a wide screen.
 */
export const useIsNarrow = (breakpoint = NARROW_PANEL_WIDTH): boolean => {
  const [width, setWidth] = useState<number | null>(lastWidth);

  useEffect(() => subscribe(setWidth), []);

  return width !== null && width > 0 && width < breakpoint;
};
