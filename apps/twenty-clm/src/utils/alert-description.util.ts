import { type ContractDeadline } from 'src/types/contract-deadline';

export const alertDescription = (
  contractName: string,
  deadline: ContractDeadline,
  days: number,
): string => {
  const when =
    days < 0 ? `${-days} days ago` : days === 0 ? 'today' : `in ${days} days`;
  return deadline.kind === 'RENEWAL_NOTICE'
    ? `Last day to serve notice on "${contractName}" is ${deadline.dueDate} (${when}). Decide: renew, renegotiate or terminate.`
    : `"${contractName}" expires on ${deadline.dueDate} (${when}).`;
};
