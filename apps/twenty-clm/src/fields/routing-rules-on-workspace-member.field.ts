import {
  FieldType,
  RelationType,
  STANDARD_OBJECT,
  defineField,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineField({
  universalIdentifier: '9b0f2917-1710-496f-9ee6-1cceacaa2a75',
  objectUniversalIdentifier:
    STANDARD_OBJECT.workspaceMember.universalIdentifier,
  type: FieldType.RELATION,
  name: 'routingRules',
  label: 'Routing rules',
  icon: 'IconRoute',
  relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.routingRule,
  relationTargetFieldMetadataUniversalIdentifier:
    '15d0d10a-2610-422b-a4ce-cb70aeb788c9',
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
});
