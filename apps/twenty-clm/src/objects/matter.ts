import {
  FieldType,
  OnDeleteAction,
  RelationType,
  STANDARD_OBJECT,
  defineObject,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineObject({
  universalIdentifier: CLM_OBJECT.matter,
  nameSingular: 'matter',
  namePlural: 'matters',
  labelSingular: 'Matter',
  labelPlural: 'Matters',
  description:
    'A matter or client engagement. Scopes ethical walls over contracts (row-level permissions, Twenty Organization tier).',
  icon: 'IconFolder',
  labelIdentifierFieldMetadataUniversalIdentifier:
    '258ef216-03bf-4edb-83bd-78913218fc27',
  fields: [
    {
      universalIdentifier: '258ef216-03bf-4edb-83bd-78913218fc27',
      type: FieldType.TEXT,
      name: 'name',
      label: 'Name',
      icon: 'IconAbc',
    },
    {
      universalIdentifier: '261a739f-4bdb-4490-a36b-2ea4f0004947',
      type: FieldType.TEXT,
      name: 'description',
      label: 'Description',
      icon: 'IconNotes',
      universalSettings: { displayedMaxRows: 4 },
    },
    {
      universalIdentifier: '6d4ba885-7816-4ffc-a366-55f52f5813fa',
      type: FieldType.BOOLEAN,
      name: 'isActive',
      label: 'Active',
      icon: 'IconToggleRight',
      defaultValue: true,
    },
    {
      universalIdentifier: 'bbe0510d-e45e-4962-bb5b-140037df1e96',
      type: FieldType.TEXT,
      name: 'membersAllowed',
      label: 'Members allowed',
      icon: 'IconUserCheck',
      description: 'Comma-separated member emails allowed inside the wall',
      universalSettings: { displayedMaxRows: 3 },
    },
    {
      universalIdentifier: 'efab842f-72b6-4764-b159-53a40a1be062',
      type: FieldType.TEXT,
      name: 'membersBlocked',
      label: 'Members blocked',
      icon: 'IconUserOff',
      description: 'Comma-separated member emails kept outside the wall',
      universalSettings: { displayedMaxRows: 3 },
    },
    {
      universalIdentifier: '0a560fe2-928b-4436-bd0d-3f46438705ee',
      type: FieldType.RELATION,
      name: 'client',
      label: 'Client',
      icon: 'IconBuilding',
      relationTargetObjectMetadataUniversalIdentifier:
        STANDARD_OBJECT.company.universalIdentifier,
      relationTargetFieldMetadataUniversalIdentifier:
        '727f66c7-9d14-49cb-9600-688867f807d2',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'clientId',
      },
    },
    {
      universalIdentifier: '159e5f38-767f-429c-9b4a-c39a4691a919',
      type: FieldType.RELATION,
      name: 'contracts',
      label: 'Contracts',
      icon: 'IconFileText',
      relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.contract,
      relationTargetFieldMetadataUniversalIdentifier:
        '457ab258-1311-4d72-a95b-e1c4e3d98aa4',
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    },
    {
      universalIdentifier: 'a360c512-2755-4e13-b4dc-8b81a1768cab',
      type: FieldType.RELATION,
      name: 'documentVersions',
      label: 'Document versions',
      icon: 'IconVersions',
      relationTargetObjectMetadataUniversalIdentifier:
        CLM_OBJECT.documentVersion,
      relationTargetFieldMetadataUniversalIdentifier:
        '6236e91e-acd0-46e9-93c0-d68ae4fb342b',
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    },
    {
      universalIdentifier: 'e15ee5ef-706d-4d07-9013-fd1ea8e8b6eb',
      type: FieldType.RELATION,
      name: 'documentClauses',
      label: 'Document clauses',
      icon: 'IconListNumbers',
      relationTargetObjectMetadataUniversalIdentifier:
        CLM_OBJECT.documentClause,
      relationTargetFieldMetadataUniversalIdentifier:
        '69b079b1-a4fb-4e7b-b54c-0d050a5d2af6',
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    },
    {
      universalIdentifier: '5bec4d0f-72a9-4f5c-9f10-05d5658414d0',
      type: FieldType.RELATION,
      name: 'documentEntities',
      label: 'Document facts',
      icon: 'IconTags',
      relationTargetObjectMetadataUniversalIdentifier:
        CLM_OBJECT.documentEntity,
      relationTargetFieldMetadataUniversalIdentifier:
        '35e35653-344a-438d-bdc5-8f7a4f693363',
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    },
  ],
});
