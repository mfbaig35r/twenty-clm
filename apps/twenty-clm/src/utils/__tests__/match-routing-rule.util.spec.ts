import { describe, expect, it } from 'vitest';

import { type RoutingRuleCandidate } from 'src/types/routing-rule-candidate';
import { matchRoutingRule } from 'src/utils/match-routing-rule.util';

const rule = (over: Partial<RoutingRuleCandidate>): RoutingRuleCandidate => ({
  id: 'r',
  contractType: 'ANY',
  minValue: null,
  priority: 100,
  isActive: true,
  assigneeId: 'm',
  ...over,
});

describe('matchRoutingRule', () => {
  it('prefers a rule for the exact type over an any-type rule, regardless of priority', () => {
    const any = rule({ id: 'any', priority: 1 });
    const nda = rule({ id: 'nda', contractType: 'NDA', priority: 50 });
    expect(
      matchRoutingRule([any, nda], { contractType: 'NDA', valueMajor: null })
        ?.id,
    ).toBe('nda');
    expect(
      matchRoutingRule([any, nda], { contractType: 'MSA', valueMajor: null })
        ?.id,
    ).toBe('any');
  });

  it('respects minimum value and priority', () => {
    const small = rule({ id: 'small', priority: 10 });
    const big = rule({ id: 'big', minValue: 100000, priority: 1 });
    expect(
      matchRoutingRule([small, big], { contractType: 'MSA', valueMajor: 50000 })
        ?.id,
    ).toBe('small');
    expect(
      matchRoutingRule([small, big], {
        contractType: 'MSA',
        valueMajor: 250000,
      })?.id,
    ).toBe('big');
  });

  it('ignores inactive rules and rules without an assignee', () => {
    expect(
      matchRoutingRule(
        [rule({ isActive: false }), rule({ assigneeId: null })],
        { contractType: 'NDA', valueMajor: null },
      ),
    ).toBeNull();
  });
});
