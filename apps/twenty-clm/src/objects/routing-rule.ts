import {
  FieldType,
  NumberDataType,
  OnDeleteAction,
  RelationType,
  STANDARD_OBJECT,
  defineObject,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineObject({
  universalIdentifier: CLM_OBJECT.routingRule,
  nameSingular: 'routingRule',
  namePlural: 'routingRules',
  labelSingular: 'Routing rule',
  labelPlural: 'Routing rules',
  description:
    'Who picks up a new contract request. A rule for a specific type beats one for any type; then the lowest priority number wins.',
  icon: 'IconRoute',
  labelIdentifierFieldMetadataUniversalIdentifier:
    '34430e79-7ebc-4f75-8d1e-3bd60ab9d10b',
  fields: [
    {
      universalIdentifier: '34430e79-7ebc-4f75-8d1e-3bd60ab9d10b',
      type: FieldType.TEXT,
      name: 'name',
      label: 'Name',
      icon: 'IconAbc',
    },
    {
      universalIdentifier: '6e218057-1cdd-40f9-b089-f6a8acb09e29',
      type: FieldType.SELECT,
      name: 'contractType',
      label: 'Contract type',
      icon: 'IconTag',
      defaultValue: "'ANY'",
      options: [
        { value: 'ANY', label: 'Any type', position: 0, color: 'gray' },
        { value: 'NDA', label: 'NDA', position: 1, color: 'sky' },
        {
          value: 'MSA',
          label: 'Master services agreement',
          position: 2,
          color: 'blue',
        },
        {
          value: 'SOW',
          label: 'Statement of work',
          position: 3,
          color: 'iris',
        },
        {
          value: 'SAAS',
          label: 'SaaS subscription',
          position: 4,
          color: 'violet',
        },
        {
          value: 'VENDOR',
          label: 'Vendor / supplier',
          position: 5,
          color: 'purple',
        },
        {
          value: 'EMPLOYMENT',
          label: 'Employment',
          position: 6,
          color: 'pink',
        },
        { value: 'LICENSE', label: 'Licence', position: 7, color: 'turquoise' },
        { value: 'LEASE', label: 'Lease', position: 8, color: 'mint' },
        { value: 'OTHER', label: 'Other', position: 9, color: 'gray' },
      ],
    },
    {
      universalIdentifier: '1a3950cf-f918-4857-a831-07d5a62d3402',
      type: FieldType.NUMBER,
      name: 'minValue',
      label: 'Minimum value',
      description:
        'Applies only to requests at or above this contract value (major units). Empty means any value.',
      icon: 'IconCoin',
      defaultValue: null,
      isNullable: true,
      universalSettings: { dataType: NumberDataType.FLOAT },
    },
    {
      universalIdentifier: '5b312c8f-879a-4b06-a7eb-55baceda742b',
      type: FieldType.NUMBER,
      name: 'priority',
      label: 'Priority',
      description: 'Lower runs first',
      icon: 'IconSortAscending',
      defaultValue: 100,
      universalSettings: { dataType: NumberDataType.INT },
    },
    {
      universalIdentifier: '0c32b9a0-fd45-4e74-a2c1-9f54a135eb07',
      type: FieldType.BOOLEAN,
      name: 'isActive',
      label: 'Active',
      icon: 'IconToggleRight',
      defaultValue: true,
    },
    {
      universalIdentifier: 'ccc7a8bf-b0ef-4f94-a003-aa7579327fd7',
      type: FieldType.TEXT,
      name: 'notes',
      label: 'Notes',
      icon: 'IconNotes',
      universalSettings: { displayedMaxRows: 3 },
    },
    {
      universalIdentifier: '15d0d10a-2610-422b-a4ce-cb70aeb788c9',
      type: FieldType.RELATION,
      name: 'assignee',
      label: 'Assign to',
      icon: 'IconUserCircle',
      relationTargetObjectMetadataUniversalIdentifier:
        STANDARD_OBJECT.workspaceMember.universalIdentifier,
      relationTargetFieldMetadataUniversalIdentifier:
        '9b0f2917-1710-496f-9ee6-1cceacaa2a75',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'assigneeId',
      },
    },
  ],
});
