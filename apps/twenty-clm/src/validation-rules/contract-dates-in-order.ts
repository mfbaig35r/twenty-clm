import { defineValidationRule, ruleExpression } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

const { field, gte, isDefined, not, or } = ruleExpression;

export default defineValidationRule({
  universalIdentifier: '0d3e6c8d-c745-4ec0-86b9-43f40f078fcc',
  objectUniversalIdentifier: CLM_OBJECT.contract,
  name: 'Contract end date is not before its effective date',
  expression: or(
    not(isDefined(field('endDate'))),
    not(isDefined(field('effectiveDate'))),
    gte(field('endDate'), field('effectiveDate')),
  ),
  message: 'The end date cannot be before the effective date',
  errorFieldUniversalIdentifier: '0040feea-4300-403e-b35f-7c16002df5dd',
});
