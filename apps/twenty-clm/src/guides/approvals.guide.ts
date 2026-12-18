import { type Guide } from 'src/types/guide';

export const approvalsGuide: Guide = {
  key: 'approvals',
  title: 'Get a contract approved',
  summary:
    'When someone asks how to send a contract for approval, how to approve or reject one, or what happens after.',
  body: `To ask for an approval:

1. Open the contract and its **Approvals** tab.
2. Choose the approver in the approver list (it starts as unassigned), then click **Request approval**. You can also start the **Request approval** workflow from the contract's record menu.

The request opens the next approval step on the contract's latest version, with the decision Pending, and the contract moves to **Pending approval**.

To decide, the approver opens the same **Approvals** tab, adds a **Comment (optional)**, and clicks **Approve** or **Reject**. Only the assigned approver or an administrator can decide a step; anyone who may write approvals can decide a step with no approver.

What happens next:

- When every step in the current round is approved, the contract becomes **Approved**.
- A rejection sends it back to **In negotiation**. A new request then starts a new round.

To see everything waiting for a decision, open **Approvals** in the sidebar, or the Approvals waiting for a decision count on **Overview**.`,
};
