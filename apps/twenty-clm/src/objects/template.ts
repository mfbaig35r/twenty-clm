import { FieldType, RelationType, defineObject } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineObject({
  universalIdentifier: CLM_OBJECT.template,
  nameSingular: 'template',
  namePlural: 'templates',
  labelSingular: 'Template',
  labelPlural: 'Templates',
  description:
    'A .docx template with variables filled from the Contract record.',
  icon: 'IconTemplate',
  labelIdentifierFieldMetadataUniversalIdentifier:
    '282c45a1-4087-4105-adcc-dff7c3287c1c',
  fields: [
    {
      universalIdentifier: '282c45a1-4087-4105-adcc-dff7c3287c1c',
      type: FieldType.TEXT,
      name: 'name',
      label: 'Name',
      icon: 'IconAbc',
    },
    {
      universalIdentifier: 'd180baa1-8757-4143-a28c-b8f3543cd5dc',
      type: FieldType.SELECT,
      name: 'contractType',
      label: 'Contract type',
      icon: 'IconTag',
      defaultValue: "'OTHER'",
      options: [
        { value: 'NDA', label: 'NDA', position: 0, color: 'sky' },
        {
          value: 'MSA',
          label: 'Master services agreement',
          position: 1,
          color: 'blue',
        },
        {
          value: 'SOW',
          label: 'Statement of work',
          position: 2,
          color: 'iris',
        },
        {
          value: 'SAAS',
          label: 'SaaS subscription',
          position: 3,
          color: 'violet',
        },
        {
          value: 'VENDOR',
          label: 'Vendor / supplier',
          position: 4,
          color: 'purple',
        },
        {
          value: 'EMPLOYMENT',
          label: 'Employment',
          position: 5,
          color: 'pink',
        },
        { value: 'LICENSE', label: 'Licence', position: 6, color: 'turquoise' },
        { value: 'LEASE', label: 'Lease', position: 7, color: 'mint' },
        { value: 'OTHER', label: 'Other', position: 8, color: 'gray' },
      ],
    },
    {
      universalIdentifier: '5f1b64b2-59fc-4cf4-bd38-3adf665dda09',
      type: FieldType.TEXT,
      name: 'storageKey',
      label: 'Storage key',
      icon: 'IconDatabase',
    },
    {
      universalIdentifier: '5f4d9e3e-1906-4d08-bd06-c21a738a93b7',
      type: FieldType.RAW_JSON,
      name: 'variables',
      label: 'Variables',
      icon: 'IconBraces',
      defaultValue: null,
      isNullable: true,
    },
    {
      universalIdentifier: 'ec103915-e602-4020-bed8-83c22ec54e6a',
      type: FieldType.BOOLEAN,
      name: 'isActive',
      label: 'Active',
      icon: 'IconToggleRight',
      defaultValue: true,
    },
    {
      universalIdentifier: 'ba6c0203-582c-46f5-9baa-a009d7212582',
      type: FieldType.TEXT,
      name: 'description',
      label: 'Description',
      icon: 'IconNotes',
      universalSettings: { displayedMaxRows: 4 },
    },
    {
      universalIdentifier: '3d6cc9c8-e9d9-41c5-b6a9-d097e2dcdf3c',
      type: FieldType.RELATION,
      name: 'contracts',
      label: 'Contracts',
      icon: 'IconFileText',
      relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.contract,
      relationTargetFieldMetadataUniversalIdentifier:
        '484fec0c-c439-4f6c-94d9-9a65e0df914e',
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    },
  ],
});
