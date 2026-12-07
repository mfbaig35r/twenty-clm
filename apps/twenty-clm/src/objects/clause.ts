import { FieldType, defineObject } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineObject({
  universalIdentifier: CLM_OBJECT.clause,
  nameSingular: 'clause',
  namePlural: 'clauses',
  labelSingular: 'Clause',
  labelPlural: 'Clauses',
  description:
    'A library clause with standard text, fallback positions and guidance.',
  icon: 'IconArticle',
  labelIdentifierFieldMetadataUniversalIdentifier:
    'bc776ed0-5672-4805-b14e-f52d1900623f',
  fields: [
    {
      universalIdentifier: 'bc776ed0-5672-4805-b14e-f52d1900623f',
      type: FieldType.TEXT,
      name: 'name',
      label: 'Title',
      icon: 'IconAbc',
    },
    {
      universalIdentifier: '3c551591-971e-44f9-adb7-3bc310f7fecb',
      type: FieldType.SELECT,
      name: 'category',
      label: 'Category',
      icon: 'IconCategory',
      defaultValue: "'OTHER'",
      options: [
        { value: 'INDEMNITY', label: 'Indemnity', position: 0, color: 'red' },
        {
          value: 'LIMITATION_OF_LIABILITY',
          label: 'Limitation of liability',
          position: 1,
          color: 'tomato',
        },
        {
          value: 'CONFIDENTIALITY',
          label: 'Confidentiality',
          position: 2,
          color: 'blue',
        },
        {
          value: 'TERMINATION',
          label: 'Termination',
          position: 3,
          color: 'orange',
        },
        { value: 'PAYMENT', label: 'Payment', position: 4, color: 'green' },
        {
          value: 'INTELLECTUAL_PROPERTY',
          label: 'Intellectual property',
          position: 5,
          color: 'violet',
        },
        {
          value: 'DATA_PROTECTION',
          label: 'Data protection',
          position: 6,
          color: 'iris',
        },
        {
          value: 'GOVERNING_LAW',
          label: 'Governing law',
          position: 7,
          color: 'gray',
        },
        {
          value: 'WARRANTIES',
          label: 'Warranties',
          position: 8,
          color: 'amber',
        },
        { value: 'OTHER', label: 'Other', position: 9, color: 'gray' },
      ],
    },
    {
      universalIdentifier: 'b84dc0be-41e2-4991-8aab-b615db8baac0',
      type: FieldType.SELECT,
      name: 'riskLevel',
      label: 'Risk level',
      icon: 'IconAlertTriangle',
      defaultValue: "'MEDIUM'",
      options: [
        { value: 'LOW', label: 'Low', position: 0, color: 'green' },
        { value: 'MEDIUM', label: 'Medium', position: 1, color: 'amber' },
        { value: 'HIGH', label: 'High', position: 2, color: 'red' },
      ],
    },
    {
      universalIdentifier: '47e4943d-ab0b-4dbe-b5f9-52e57762166e',
      type: FieldType.TEXT,
      name: 'standardText',
      label: 'Standard text',
      icon: 'IconAlignLeft',
      universalSettings: { displayedMaxRows: 12 },
    },
    {
      universalIdentifier: 'eee41e0d-06a8-4045-ae94-4905e47306e0',
      type: FieldType.TEXT,
      name: 'fallbackPositions',
      label: 'Fallback positions',
      icon: 'IconArrowsShuffle',
      universalSettings: { displayedMaxRows: 8 },
    },
    {
      universalIdentifier: '822bcfca-1e40-4338-a610-73d92b279b0d',
      type: FieldType.TEXT,
      name: 'guidanceNotes',
      label: 'Guidance notes',
      icon: 'IconBulb',
      universalSettings: { displayedMaxRows: 6 },
    },
    {
      universalIdentifier: 'b7b8b0a7-cc8c-4f59-8b8e-0bc9b56f0518',
      type: FieldType.BOOLEAN,
      name: 'isActive',
      label: 'Active',
      icon: 'IconToggleRight',
      defaultValue: true,
    },
  ],
});
