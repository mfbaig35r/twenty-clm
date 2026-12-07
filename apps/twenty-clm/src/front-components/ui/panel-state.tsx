import { type ReactNode } from 'react';
import { Callout } from 'twenty-ui/components/feedback';
import { Skeleton } from 'twenty-ui/primitives/feedback';
import { Card } from 'twenty-ui/primitives/surfaces';
import { useTheme } from 'twenty-ui/theme';

type PanelStateProps<T> = {
  data: T | null;
  error: string | null;
  /** What failed, in the user's words: "Could not load versions". */
  errorTitle: string;
  isEmpty?: (data: T) => boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  /** Skeleton rows to hold the layout while the first load runs. */
  rows?: number;
  children: (data: T) => ReactNode;
};

/**
 * The four states every panel goes through, rendered the same way everywhere: skeleton rows until the
 * first load resolves, an error Callout when a load failed (above stale data when there is some, so a
 * failed refresh does not blank the panel), an empty Callout, then the content.
 */
export const PanelState = <T,>({
  data,
  error,
  errorTitle,
  isEmpty,
  emptyTitle = 'Nothing here yet',
  emptyDescription,
  emptyAction,
  rows = 3,
  children,
}: PanelStateProps<T>) => {
  const theme = useTheme();

  const errorCallout = error ? (
    <Callout status="error" title={errorTitle} description={error} fullWidth />
  ) : null;

  if (data === null) {
    if (errorCallout) return errorCallout;
    return (
      <Card.Root fullWidth aria-busy="true" aria-label="Loading">
        {Array.from({ length: rows }, (_, index) => (
          <Card.Content
            key={index}
            divider={index < rows - 1}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: theme.spacing['1'],
            }}
          >
            <Skeleton layout="block" width="55%" height={theme.spacing['4']} />
            <Skeleton layout="block" width="80%" height={theme.spacing['3']} />
          </Card.Content>
        ))}
      </Card.Root>
    );
  }

  if (isEmpty?.(data)) {
    return (
      <>
        {errorCallout}
        <Callout
          status="info"
          title={emptyTitle}
          description={emptyDescription}
          action={emptyAction}
          fullWidth
        />
      </>
    );
  }

  return (
    <>
      {errorCallout}
      {children(data)}
    </>
  );
};
