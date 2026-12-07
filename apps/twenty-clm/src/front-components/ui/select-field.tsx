import { Select } from 'twenty-ui/primitives/input';

import { PopupHost, usePopupHost } from 'src/front-components/ui/popup-host';

type SelectItem = { value: string; label: string };

type SelectFieldProps = {
  value: string | null;
  onValueChange: (value: string | null) => void;
  items: SelectItem[];
  placeholder?: string;
  ariaLabel: string;
  size?: 'sm' | 'md';
  disabled?: boolean;
  width?: number | string;
};

/** Twenty's Select, flattened to a value/onChange API so forms and toolbars share one control at one of the two Twenty heights. */
export const SelectField = ({
  value,
  onValueChange,
  items,
  placeholder = 'Choose…',
  ariaLabel,
  size = 'md',
  disabled,
  width,
}: SelectFieldProps) => {
  const { host, setHost } = usePopupHost();
  return (
    <PopupHost
      setHost={setHost}
      style={{ width: width ?? '100%', maxWidth: '100%' }}
    >
      <Select.Root
        value={value}
        onValueChange={(next) => onValueChange((next as string | null) ?? null)}
        items={items}
        disabled={disabled}
      >
        <Select.Trigger
          aria-label={ariaLabel}
          size={size}
          style={{ width: '100%', minWidth: 0 }}
        >
          <Select.Value placeholder={placeholder} />
          <Select.Icon />
        </Select.Trigger>
        <Select.Portal container={host}>
          <Select.Positioner
            align="start"
            sideOffset={8}
            alignItemWithTrigger={false}
          >
            {/* Long lists (every version of a contract, every member) scroll instead of running off the widget. */}
            <Select.Popup
              style={{
                maxHeight: 'min(320px, var(--available-height))',
                overflowY: 'auto',
              }}
            >
              {items.map((item) => (
                <Select.Item key={item.value} value={item.value}>
                  <Select.ItemText>{item.label}</Select.ItemText>
                  <Select.ItemIndicator />
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </PopupHost>
  );
};
