import { useState } from 'react';
import { useLocale } from 'twenty-sdk/front-component';
import { DatePicker } from 'twenty-ui/components/input';
import { Dropdown } from 'twenty-ui/components/navigation';
import { IconCalendar, IconX } from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';
import { useTheme } from 'twenty-ui/theme';

type DateFieldProps = {
  value: string | null;
  onValueChange: (date: string | null) => void;
  ariaLabel: string;
  placeholder?: string;
  size?: 'sm' | 'md';
  /** YYYY-MM-DD; earlier days cannot be picked. */
  minDate?: string | null;
};

const today = () => new Date().toISOString().slice(0, 10);

const formatDate = (iso: string, locale: string): string =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/**
 * Twenty's calendar behind a button that sits at the same height as the other controls.
 * Values are YYYY-MM-DD, what the API stores; the label follows the workspace locale.
 */
export const DateField = ({ value, onValueChange, ariaLabel, placeholder = 'Pick a date', size = 'md', minDate }: DateFieldProps) => {
  const theme = useTheme();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [viewedMonth, setViewedMonth] = useState((value ?? today()).slice(0, 7));

  return (
    <Dropdown.Root type="panel" open={open} onOpenChange={setOpen}>
      <Dropdown.Trigger
        render={
          <Button variant="outline" size={size} fullWidth startIcon={<IconCalendar size={14} />} aria-label={ariaLabel} style={{ justifyContent: 'flex-start' }}>
            <span style={{ color: value ? undefined : theme.font.color.light }}>{value ? formatDate(value, locale) : placeholder}</span>
          </Button>
        }
      />
      <Dropdown.Content aria-label={ariaLabel} width={300} align="start">
        <div style={{ padding: theme.spacing['2'] }}>
          <DatePicker
            aria-label={ariaLabel}
            value={value}
            onValueChange={(date) => onValueChange(date)}
            onValueSelect={() => setOpen(false)}
            viewedMonth={viewedMonth}
            onViewedMonthChange={setViewedMonth}
            weekStart={1}
            locale={locale}
            previousMonthLabel="Previous month"
            nextMonthLabel="Next month"
            monthLabel="Month"
            yearLabel="Year"
            isDateUnavailable={minDate ? (date) => date < minDate : undefined}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing['2'], paddingTop: theme.spacing['2'] }}>
            <Button size="sm" variant="ghost" onClick={() => { onValueChange(today()); setViewedMonth(today().slice(0, 7)); setOpen(false); }}>Today</Button>
            <Button size="sm" variant="ghost" startIcon={<IconX size={12} />} disabled={!value} onClick={() => { onValueChange(null); setOpen(false); }}>Clear</Button>
          </div>
        </div>
      </Dropdown.Content>
    </Dropdown.Root>
  );
};
