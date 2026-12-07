import { type ReactNode } from 'react';
import { useTheme } from 'twenty-ui/theme';

import {
  FORM_MAX_WIDTH,
  PAGE_MAX_WIDTH,
} from 'src/front-components/ui/layout-constants';

type PanelRootProps = {
  /** panel: a record-page tab; page: a standalone page, centred; form: a standalone page kept narrow. */
  variant?: 'panel' | 'page' | 'form';
  children: ReactNode;
};

/** The outer box of every front component: one padding, one rhythm, one page width. */
export const PanelRoot = ({ variant = 'panel', children }: PanelRootProps) => {
  const theme = useTheme();
  const isPage = variant !== 'panel';
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: theme.spacing[isPage ? '4' : '3'],
        padding: theme.spacing[isPage ? '4' : '3'],
        ...(isPage
          ? {
              maxWidth: variant === 'form' ? FORM_MAX_WIDTH : PAGE_MAX_WIDTH,
              margin: '0 auto',
              width: '100%',
              boxSizing: 'border-box' as const,
            }
          : {}),
      }}
    >
      {children}
    </div>
  );
};
