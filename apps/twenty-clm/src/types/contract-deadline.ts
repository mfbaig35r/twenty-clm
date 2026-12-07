export type ContractDeadline = {
  kind: 'RENEWAL_NOTICE' | 'EXPIRY';
  dueDate: string;
};
