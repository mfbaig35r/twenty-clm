import { parseDate } from 'src/utils/parse-date.util';
import {
  CONTRACT_STATUSES,
  CONTRACT_TYPES,
  type ProposableField,
} from 'src/extraction/types';

export type ContractPatch = Partial<{
  name: string;
  contractType: string;
  effectiveDate: string;
  endDate: string;
  noticePeriodDays: number;
  autoRenew: boolean;
  governingLaw: string;
  status: string;
  value: { amountMicros: number; currencyCode: string };
}>;

/** Turns a proposal's display value into the contract field's shape, or explains why it cannot. */
export const coerceProposedValue = (
  field: Exclude<ProposableField, 'counterpartyName'>,
  value: string,
): { patch: ContractPatch } | { error: string } => {
  const v = value.trim();
  switch (field) {
    case 'name':
      return v.length >= 3
        ? { patch: { name: v.slice(0, 200) } }
        : { error: 'too short for a title' };
    case 'contractType': {
      const t = v.toUpperCase().replace(/[^A-Z]/g, '');
      return (CONTRACT_TYPES as readonly string[]).includes(t)
        ? { patch: { contractType: t } }
        : { error: `"${v}" is not one of ${CONTRACT_TYPES.join(', ')}` };
    }
    case 'effectiveDate':
    case 'endDate': {
      const iso = parseDate(v);
      return iso
        ? { patch: { [field]: iso } }
        : { error: `"${v}" is not a date` };
    }
    case 'noticePeriodDays': {
      const n = Number(v.replace(/[^\d.]/g, ''));
      return Number.isFinite(n) && n > 0
        ? { patch: { noticePeriodDays: Math.round(n) } }
        : { error: `"${v}" is not a number of days` };
    }
    case 'autoRenew': {
      if (/^(true|yes)$/i.test(v)) return { patch: { autoRenew: true } };
      if (/^(false|no)$/i.test(v)) return { patch: { autoRenew: false } };
      return { error: `"${v}" is not yes or no` };
    }
    case 'status': {
      const s = v
        .toUpperCase()
        .replace(/[^A-Z]+/g, '_')
        .replace(/^_|_$/g, '');
      return (CONTRACT_STATUSES as readonly string[]).includes(s)
        ? { patch: { status: s } }
        : { error: `"${v}" is not one of ${CONTRACT_STATUSES.join(', ')}` };
    }
    case 'governingLaw':
      return v ? { patch: { governingLaw: v } } : { error: 'empty' };
    case 'value': {
      const m = v.match(
        /^([A-Za-z]{3}|[£$€])?\s*([\d,]+(?:\.\d+)?)\s*([A-Za-z]{3})?$/,
      );
      if (!m) return { error: `"${v}" is not an amount` };
      // The prompts ask for "<ISO currency> <amount>"; a bare number is refused rather than guessed in one currency.
      const symbol = m[1] ?? m[3];
      if (!symbol) return { error: `"${v}" has no ISO currency` };
      const currency =
        ({ '£': 'GBP', $: 'USD', '€': 'EUR' } as Record<string, string>)[
          symbol
        ] ?? symbol.toUpperCase();
      return {
        patch: {
          value: {
            amountMicros: Math.round(
              Number(m[2].replace(/,/g, '')) * 1_000_000,
            ),
            currencyCode: currency,
          },
        },
      };
    }
  }
};
