export type RoutingRuleCandidate = {
  id: string;
  contractType: string | null;
  minValue: number | null;
  priority: number | null;
  isActive: boolean | null;
  assigneeId: string | null;
};
