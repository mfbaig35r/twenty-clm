import { type Guide } from 'src/types/guide';

export const obligationsAndRenewalsGuide: Guide = {
  key: 'obligations-and-renewals',
  title: 'Track obligations and renewals',
  summary:
    'When someone asks about deadlines, notice periods, renewals or what a contract obliges them to do.',
  body: `A contract's **Obligations** tab has three parts.

Renewals. When a notice deadline or an expiry is coming, a card offers **Renew**, **Renegotiate** or **Terminate**. Renew sets the contract to Renewed and rolls the end date forward one term, or to the date you enter. Renegotiate sets it to In negotiation; Terminate to Terminated. Each closes the open notice and expiry items.

Duties read from the document. Under Read from the document, proposed obligations are grouped by kind (payments, notices, reporting, deliverables, covenants). **Accept** starts tracking one; **Dismiss** drops it. Each group has **Accept all** and **Dismiss all**.

Tracked obligations. Mark one **Done**, **Cancel** it, or **Reopen** it.

Every morning a sweep looks at contracts that are signed, active, expiring or renewed. From the end date and the notice period (both fields on the contract) it creates notice deadline and expiry items when they fall inside the alert window (90 days unless **Setup** says otherwise), marks late ones overdue, and moves signed or active contracts to Expiring. A contract with no end date gets no deadlines: fill in the end date and notice period first.

**Obligations** in the sidebar lists them across all contracts; **Overview** counts what is due soon and overdue.`,
};
