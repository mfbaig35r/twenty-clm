import { computeContractDeadlines } from 'src/utils/compute-contract-deadlines.util';

export type RenewalContract = {
  id: string;
  name: string;
  status: string | null;
  endDate: string | null;
  noticePeriodDays: number | null;
  autoRenew: boolean | null;
  counterparty: { id: string; name: string } | null;
};

export type RenewalDeadline = {
  contract_id: string;
  contract: string;
  counterparty: { id: string; name: string } | null;
  status: string | null;
  kind: 'notice' | 'expiry';
  due_date: string;
  days_until: number;
  /** `missed` when the last day to serve notice has passed while the contract still runs. */
  timing: 'upcoming' | 'missed';
  end_date: string;
  notice_period_days: number | null;
  auto_renew: boolean;
};

export type RenewalWindow = {
  deadlines: RenewalDeadline[];
  /** Live contracts with no end date: they cannot be scheduled and must be reported, not dropped. */
  unscheduled: { id: string; name: string }[];
  /** Contracts whose end date precedes their effective date or is otherwise unusable. */
  defective: { id: string; name: string; reason: string }[];
};

const DAY_MS = 86_400_000;
const utcDate = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
export const daysBetween = (fromIso: string, toIso: string): number =>
  Math.round((utcDate(toIso) - utcDate(fromIso)) / DAY_MS);

/**
 * The notice and expiry deadlines falling within `windowDays` of `today` (a calendar date, compared in UTC),
 * plus notices already missed on contracts whose end date is still ahead. Computed from the contract fields on
 * the server so a model never does date arithmetic over paged rows.
 */
export const renewalWindow = (
  contracts: readonly RenewalContract[],
  today: string,
  windowDays: number,
  kinds: readonly ('notice' | 'expiry')[] = ['notice', 'expiry'],
  effectiveDates: Readonly<Record<string, string | null | undefined>> = {},
): RenewalWindow => {
  const deadlines: RenewalDeadline[] = [];
  const unscheduled: RenewalWindow['unscheduled'] = [];
  const defective: RenewalWindow['defective'] = [];
  for (const c of contracts) {
    if (!c.endDate) {
      unscheduled.push({ id: c.id, name: c.name });
      continue;
    }
    const effective = effectiveDates[c.id];
    if (effective && daysBetween(effective, c.endDate) < 0) {
      defective.push({
        id: c.id,
        name: c.name,
        reason: `end date ${c.endDate.slice(0, 10)} precedes effective date ${effective.slice(0, 10)}`,
      });
      continue;
    }
    const endAhead = daysBetween(today, c.endDate) >= 0;
    for (const d of computeContractDeadlines({
      endDate: c.endDate,
      noticePeriodDays: c.noticePeriodDays,
      autoRenew: c.autoRenew === true,
    })) {
      const kind = d.kind === 'RENEWAL_NOTICE' ? 'notice' : 'expiry';
      if (!kinds.includes(kind)) continue;
      const days = daysBetween(today, d.dueDate);
      const inWindow = days >= 0 && days <= windowDays;
      const missedNotice = kind === 'notice' && days < 0 && endAhead;
      if (!inWindow && !missedNotice) continue;
      deadlines.push({
        contract_id: c.id,
        contract: c.name,
        counterparty: c.counterparty,
        status: c.status,
        kind,
        due_date: d.dueDate,
        days_until: days,
        timing: missedNotice ? 'missed' : 'upcoming',
        end_date: c.endDate.slice(0, 10),
        notice_period_days: c.noticePeriodDays,
        auto_renew: c.autoRenew === true,
      });
    }
  }
  deadlines.sort(
    (a, b) =>
      a.due_date.localeCompare(b.due_date) ||
      a.contract.localeCompare(b.contract),
  );
  return { deadlines, unscheduled, defective };
};
