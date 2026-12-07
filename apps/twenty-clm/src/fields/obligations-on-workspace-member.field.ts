import {
  FieldType,
  RelationType,
  STANDARD_OBJECT,
  defineField,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineField({
  universalIdentifier: '20ba1864-733b-4586-959f-e51d2035f782',
  objectUniversalIdentifier:
    STANDARD_OBJECT.workspaceMember.universalIdentifier,
  type: FieldType.RELATION,
  name: 'obligations',
  label: 'Obligations',
  icon: 'IconChecklist',
  relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.obligation,
  relationTargetFieldMetadataUniversalIdentifier:
    '2d5d17f5-3104-459d-88d8-5abcfefd5318',
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
});
