import { defineValidationRule, ruleExpression } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

const { field, isNonEmptyString } = ruleExpression;

export default defineValidationRule({
  universalIdentifier: '87914302-148a-49c4-b5fe-3b33c85ca7d0',
  objectUniversalIdentifier: CLM_OBJECT.contract,
  name: 'Contract has a title',
  expression: isNonEmptyString(field('name')),
  message: 'A contract needs a title',
  errorFieldUniversalIdentifier: 'd125d7e8-729f-4733-a96b-46ad9a840bf9',
});
