import {
  FieldType,
  RelationType,
  STANDARD_OBJECT,
  defineField,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineField({
  universalIdentifier: 'a560b898-828f-4779-8c96-ae3137f21fc3',
  objectUniversalIdentifier:
    STANDARD_OBJECT.workspaceMember.universalIdentifier,
  type: FieldType.RELATION,
  name: 'ownedContracts',
  label: 'Owned contracts',
  icon: 'IconFileText',
  relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.contract,
  relationTargetFieldMetadataUniversalIdentifier:
    'da2612ff-724c-4a55-b590-18ecb005aa35',
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
});
