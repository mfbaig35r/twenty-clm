import { type CSSProperties, type ReactNode, useState } from 'react';

/**
 * A positioned element to portal a field's popup into.
 *
 * The widget renderer wraps every front component in an element with `contain: layout`, which
 * makes it the containing block for absolutely positioned popups, while floating-ui (inside the
 * worker's partial DOM) measures against the host's outer container. The two disagree, and the
 * popup lands one widget-offset away from its trigger: off-screen in the record side panel.
 * Portalling into a `position: relative` host next to the trigger makes both the same element.
 */
export const usePopupHost = () => {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  return { host: host ?? undefined, setHost };
};

type PopupHostProps = {
  setHost: (element: HTMLDivElement | null) => void;
  style?: CSSProperties;
  children: ReactNode;
};

export const PopupHost = ({ setHost, style, children }: PopupHostProps) => (
  <div ref={setHost} style={{ position: 'relative', minWidth: 0, ...style }}>
    {children}
  </div>
);
