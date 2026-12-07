type Decision = 'PENDING' | 'APPROVED' | 'REJECTED' | null;

/**
 * Derive the contract status from its approval steps, in step order.
 * A rejection ends the current round and sends the contract back to negotiation; steps opened after the
 * last rejection form a new round. Within the current round: all approved → Approved, otherwise Pending.
 */
export const resolveContractApprovalStatus = (
  decisionsInStepOrder: Decision[],
): 'APPROVED' | 'IN_NEGOTIATION' | 'PENDING_APPROVAL' => {
  const lastRejection = decisionsInStepOrder.lastIndexOf('REJECTED');
  const currentRound = decisionsInStepOrder.slice(lastRejection + 1);
  if (currentRound.length === 0)
    return lastRejection >= 0 ? 'IN_NEGOTIATION' : 'PENDING_APPROVAL';
  return currentRound.every((d) => d === 'APPROVED')
    ? 'APPROVED'
    : 'PENDING_APPROVAL';
};
