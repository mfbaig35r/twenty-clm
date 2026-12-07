import {
  FieldType,
  RelationType,
  STANDARD_OBJECT,
  defineField,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineField({
  universalIdentifier: 'edc51247-4186-4b2f-bf83-24e3c17fec72',
  objectUniversalIdentifier: STANDARD_OBJECT.person.universalIdentifier,
  type: FieldType.RELATION,
  name: 'contracts',
  label: 'Contracts',
  icon: 'IconFileText',
  relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.contract,
  relationTargetFieldMetadataUniversalIdentifier:
    '0efadaaf-3e40-4e69-80d2-a65da05e87aa',
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
});
