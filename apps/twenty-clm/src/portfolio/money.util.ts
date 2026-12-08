/**
 * Twenty stores money as a CURRENCY composite with `amountMicros` (amount x 1,000,000) and a currency code.
 * These helpers turn that into a decimal string in major units and sum by currency with integers only, so a
 * portfolio total is exact to the cent and never crosses currencies.
 */
export type Money = { amount: string; currency: string | null };

const MICROS = 1_000_000n;

export const microsToDecimal = (micros: number | string): string => {
  const value = BigInt(
    typeof micros === 'number' ? Math.trunc(micros) : micros,
  );
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const whole = abs / MICROS;
  const cents = (abs % MICROS) / 10_000n;
  return `${negative ? '-' : ''}${whole}.${cents.toString().padStart(2, '0')}`;
};

export const toMoney = (
  value:
    | { amountMicros?: number | string | null; currencyCode?: string | null }
    | null
    | undefined,
): Money | null => {
  const micros = value?.amountMicros;
  if (
    micros === null ||
    micros === undefined ||
    micros === '' ||
    Number(micros) === 0
  )
    return null;
  return {
    amount: microsToDecimal(micros),
    currency: value?.currencyCode || null,
  };
};

export type CurrencyTotal = {
  currency: string;
  contracts: number;
  total: string;
};

/** Totals per currency plus the count of records with no value, so a sum never hides what it left out. */
export const sumByCurrency = (
  values: readonly (
    | { amountMicros?: number | string | null; currencyCode?: string | null }
    | null
    | undefined
  )[],
): { totals: CurrencyTotal[]; withoutValue: number } => {
  const acc = new Map<string, { contracts: number; micros: bigint }>();
  let withoutValue = 0;
  for (const value of values) {
    const micros = value?.amountMicros;
    if (
      micros === null ||
      micros === undefined ||
      micros === '' ||
      Number(micros) === 0
    ) {
      withoutValue += 1;
      continue;
    }
    const currency = value?.currencyCode || 'UNKNOWN';
    const entry = acc.get(currency) ?? { contracts: 0, micros: 0n };
    entry.contracts += 1;
    entry.micros += BigInt(
      typeof micros === 'number' ? Math.trunc(micros) : micros,
    );
    acc.set(currency, entry);
  }
  const totals = [...acc.entries()]
    .map(([currency, { contracts, micros }]) => ({
      currency,
      contracts,
      total: microsToDecimal(micros.toString()),
    }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
  return { totals, withoutValue };
};
