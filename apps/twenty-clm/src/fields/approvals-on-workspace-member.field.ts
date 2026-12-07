import {
  FieldType,
  RelationType,
  STANDARD_OBJECT,
  defineField,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineField({
  universalIdentifier: 'aaea6475-9e4b-48c1-ac93-59e4fa0b06e6',
  objectUniversalIdentifier:
    STANDARD_OBJECT.workspaceMember.universalIdentifier,
  type: FieldType.RELATION,
  name: 'approvals',
  label: 'Approvals',
  icon: 'IconCircleCheck',
  relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.approval,
  relationTargetFieldMetadataUniversalIdentifier:
    '1203fdd6-01bf-4681-9efd-dfd124066559',
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
});
