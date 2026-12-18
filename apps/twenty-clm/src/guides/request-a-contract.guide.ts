import { type Guide } from 'src/types/guide';

export const requestAContractGuide: Guide = {
  key: 'request-a-contract',
  title: 'Request a contract',
  summary:
    'When someone needs a new contract from legal, or asks how requests reach the right attorney.',
  body: `1. In the sidebar, open **Contracts**, then **Request a contract**.
2. Fill in **Title** (required), **Contract type**, the **Counterparty** (search for the company, or leave **Not in the list yet** when it is new), **Estimated value** with its **Currency**, the dates it is **Needed from** and **Until**, and **What is this for?**.
3. Click **Submit request**. The contract is created with the status Requested and opens.

Who picks it up is decided by **Routing rules** (in **Legal library**). Only active rules with someone to assign count. A rule matches when its type is the contract's type, or any type, and the value is at or above its minimum. A rule for the exact type wins over one for any type; among those, the lowest priority number wins. A contract that already has an owner keeps it. Every routing decision is in the **Audit log**.

If no rule matches, the request has no owner: legal ops should add a rule for that case or assign it by hand.`,
};
