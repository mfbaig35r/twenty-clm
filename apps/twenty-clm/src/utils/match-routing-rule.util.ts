import { type RoutingRuleCandidate } from 'src/types/routing-rule-candidate';

type RequestShape = { contractType: string | null; valueMajor: number | null };

/**
 * Pick the rule that should own a new request: active with an assignee, type matches (exact beats ANY),
 * value at or above the rule's minimum, then the lowest priority number. Null when nothing applies.
 */
export const matchRoutingRule = (
  rules: RoutingRuleCandidate[],
  request: RequestShape,
): RoutingRuleCandidate | null => {
  const isSpecific = (rule: RoutingRuleCandidate) =>
    !!rule.contractType && rule.contractType !== 'ANY';
  const applicable = rules.filter((rule) => {
    if (rule.isActive === false || !rule.assigneeId) return false;
    const typeOk =
      !isSpecific(rule) || rule.contractType === request.contractType;
    const valueOk =
      rule.minValue === null ||
      rule.minValue === undefined ||
      (request.valueMajor ?? 0) >= rule.minValue;
    return typeOk && valueOk;
  });
  applicable.sort(
    (a, b) =>
      Number(isSpecific(b)) - Number(isSpecific(a)) ||
      (a.priority ?? 100) - (b.priority ?? 100),
  );
  return applicable[0] ?? null;
};
