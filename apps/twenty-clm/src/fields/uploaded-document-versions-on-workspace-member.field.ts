import {
  FieldType,
  RelationType,
  STANDARD_OBJECT,
  defineField,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineField({
  universalIdentifier: '8c4c4f4b-8f41-40f2-ad38-17c29f641e58',
  objectUniversalIdentifier:
    STANDARD_OBJECT.workspaceMember.universalIdentifier,
  type: FieldType.RELATION,
  name: 'uploadedDocumentVersions',
  label: 'Uploaded versions',
  icon: 'IconVersions',
  relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.documentVersion,
  relationTargetFieldMetadataUniversalIdentifier:
    '9081d924-10a2-4256-9c41-93a4cb6f519c',
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
});
