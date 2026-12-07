import { type ExtractableField } from 'src/extraction/types';

export type ContractSnapshot = {
  name?: string | null;
  contractType?: string | null;
  effectiveDate?: string | null;
  endDate?: string | null;
  noticePeriodDays?: number | null;
  autoRenew?: boolean | null;
  governingLaw?: string | null;
  value?: {
    amountMicros?: number | string | null;
    currencyCode?: string | null;
  } | null;
  counterparty?: { name?: string | null } | null;
  counterpartyContact?: {
    name?: { firstName?: string | null; lastName?: string | null } | null;
  } | null;
};

/** The contract's current value for a field, in the same display form proposals use, so the two compare. */
export const currentContractValue = (
  contract: ContractSnapshot,
  field: ExtractableField,
): string => {
  switch (field) {
    case 'name':
      return contract.name ?? '';
    case 'contractType':
      return contract.contractType ?? '';
    case 'counterpartyName':
      return (
        contract.counterparty?.name ??
        [
          contract.counterpartyContact?.name?.firstName,
          contract.counterpartyContact?.name?.lastName,
        ]
          .filter(Boolean)
          .join(' ')
      );
    case 'effectiveDate':
      return contract.effectiveDate?.slice(0, 10) ?? '';
    case 'endDate':
      return contract.endDate?.slice(0, 10) ?? '';
    case 'noticePeriodDays':
      return contract.noticePeriodDays === null ||
        contract.noticePeriodDays === undefined
        ? ''
        : String(contract.noticePeriodDays);
    case 'autoRenew':
      return contract.autoRenew === null || contract.autoRenew === undefined
        ? ''
        : String(contract.autoRenew);
    case 'governingLaw':
      return contract.governingLaw ?? '';
    case 'value':
      // An amount without a currency code is shown bare; proposals always carry a code, so it never compares equal.
      return contract.value?.amountMicros
        ? `${contract.value.currencyCode ?? ''} ${Number(contract.value.amountMicros) / 1_000_000}`.trim()
        : '';
  }
};
