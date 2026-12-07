import {
  FieldType,
  RelationType,
  STANDARD_OBJECT,
  defineField,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineField({
  universalIdentifier: '727f66c7-9d14-49cb-9600-688867f807d2',
  objectUniversalIdentifier: STANDARD_OBJECT.company.universalIdentifier,
  type: FieldType.RELATION,
  name: 'matters',
  label: 'Matters',
  icon: 'IconFolder',
  relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.matter,
  relationTargetFieldMetadataUniversalIdentifier:
    '0a560fe2-928b-4436-bd0d-3f46438705ee',
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
});
