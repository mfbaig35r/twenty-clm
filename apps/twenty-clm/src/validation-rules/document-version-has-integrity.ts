import { defineValidationRule, ruleExpression } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

const { and, field, isNonEmptyString } = ruleExpression;

export default defineValidationRule({
  universalIdentifier: '009073dd-3a89-4d30-a5ef-fad973cedfd6',
  objectUniversalIdentifier: CLM_OBJECT.documentVersion,
  name: 'Document version has a storage key and a hash',
  expression: and(
    isNonEmptyString(field('storageKey')),
    isNonEmptyString(field('sha256')),
  ),
  message:
    'A document version must carry its storage key and SHA-256; create versions through the app',
});
