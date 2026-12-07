import { defineValidationRule, ruleExpression } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

const { field, gte, isDefined, not, or } = ruleExpression;

export default defineValidationRule({
  universalIdentifier: '9a13f980-c82e-4da0-b3b3-b80290419940',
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
