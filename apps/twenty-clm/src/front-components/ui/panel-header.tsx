import { type ReactNode } from 'react';
import { Section } from 'twenty-ui/components/layout';
import { useTheme } from 'twenty-ui/theme';

import { useWidgetWidth } from 'src/front-components/ui/use-widget-width';

type PanelHeaderProps = {
  title: string;
  description?: string;
  actions?: ReactNode;
};

/** Breakpoint under which a panel is "narrow": Twenty's record side panel, or a small widget. */
export const NARROW_PANEL_WIDTH = 720;

/**
 * Section.Header that survives the record side panel. Wide: title left, actions right.
 * Narrow: actions drop under the title and wrap, so the title never collapses.
 */
export const PanelHeader = ({
  title,
  description,
  actions,
}: PanelHeaderProps) => {
  const theme = useTheme();
  const narrow = useWidgetWidth() < NARROW_PANEL_WIDTH;
  const actionRow = actions ? (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: theme.spacing['2'],
        flexWrap: 'wrap',
        minWidth: 0,
        justifyContent: narrow ? 'flex-start' : 'flex-end',
      }}
    >
      {actions}
    </div>
  ) : null;

  if (narrow) {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: theme.spacing['2'],
          minWidth: 0,
        }}
      >
        <Section.Header title={title} description={description} />
        {actionRow}
      </div>
    );
  }
  return (
    <Section.Header
      title={title}
      description={description}
      actions={actionRow ?? undefined}
    />
  );
};
