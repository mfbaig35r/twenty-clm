import { type TemplateContext } from 'src/types/template-context';

type ContractForTemplate = {
  name: string | null;
  contractType: string | null;
  value: {
    amountMicros: number | string | null;
    currencyCode: string | null;
  } | null;
  effectiveDate: string | null;
  endDate: string | null;
  noticePeriodDays: number | null;
  autoRenew: boolean | null;
  governingLaw: string | null;
  summary: string | null;
  counterparty: { name: string | null } | null;
  counterpartyContact: {
    name: { firstName: string | null; lastName: string | null } | null;
  } | null;
  owner: {
    name: { firstName: string | null; lastName: string | null } | null;
  } | null;
};

const TYPE_LABEL: Record<string, string> = {
  NDA: 'Non-disclosure agreement',
  MSA: 'Master services agreement',
  SOW: 'Statement of work',
  SAAS: 'SaaS subscription agreement',
  VENDOR: 'Vendor agreement',
  EMPLOYMENT: 'Employment agreement',
  LICENSE: 'Licence agreement',
  LEASE: 'Lease',
  OTHER: 'Agreement',
};

const fullName = (
  name:
    { firstName: string | null; lastName: string | null } | null | undefined,
): string => [name?.firstName, name?.lastName].filter(Boolean).join(' ');

const longDate = (iso: string | null): string =>
  iso
    ? new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : '';

const money = (value: ContractForTemplate['value']): string => {
  if (!value?.amountMicros) return '';
  const amount = Number(value.amountMicros) / 1_000_000;
  return `${value.currencyCode ?? ''} ${amount.toLocaleString('en-GB', { maximumFractionDigits: 2 })}`.trim();
};

/** Flatten a contract into the placeholder vocabulary templates use. Empty strings for unknowns, never "undefined". */
export const buildTemplateContext = (
  contract: ContractForTemplate,
  today = new Date(),
): TemplateContext => ({
  contract_title: contract.name ?? '',
  contract_type: TYPE_LABEL[contract.contractType ?? ''] ?? TYPE_LABEL.OTHER,
  counterparty: contract.counterparty?.name ?? '',
  counterparty_contact: fullName(contract.counterpartyContact?.name),
  owner: fullName(contract.owner?.name),
  value: money(contract.value),
  currency: contract.value?.currencyCode ?? '',
  effective_date: longDate(contract.effectiveDate),
  end_date: longDate(contract.endDate),
  notice_period_days: contract.noticePeriodDays
    ? String(contract.noticePeriodDays)
    : '',
  auto_renew: contract.autoRenew
    ? 'automatically renews'
    : 'does not renew automatically',
  governing_law: contract.governingLaw ?? '',
  summary: contract.summary ?? '',
  today: longDate(today.toISOString()),
});
