import { IconRefresh } from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';

type RefreshButtonProps = {
  onClick: () => void;
  /** A load is in flight: the button shows it and cannot be pressed again. */
  loading: boolean;
  /** Something else is running (an upload, a decision) and a reload would race it. */
  disabled?: boolean;
  children?: string;
};

/** The Refresh action every panel header carries, with one look and one loading behaviour. */
export const RefreshButton = ({
  onClick,
  loading,
  disabled = false,
  children = 'Refresh',
}: RefreshButtonProps) => (
  <Button
    size="sm"
    variant="outline"
    startIcon={<IconRefresh size={14} />}
    loading={loading}
    disabled={loading || disabled}
    onClick={onClick}
  >
    {children}
  </Button>
);
