import {
  FieldType,
  RelationType,
  STANDARD_OBJECT,
  defineField,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineField({
  universalIdentifier: 'c988d1ae-8f94-4a79-8977-298a14e9fc57',
  objectUniversalIdentifier: STANDARD_OBJECT.company.universalIdentifier,
  type: FieldType.RELATION,
  name: 'contracts',
  label: 'Contracts',
  icon: 'IconFileText',
  relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.contract,
  relationTargetFieldMetadataUniversalIdentifier:
    'b2b8ffd0-e5ef-4af1-8418-03ead9e3a944',
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
});
