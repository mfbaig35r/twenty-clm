import {
  FieldType,
  NumberDataType,
  OnDeleteAction,
  RelationType,
  defineObject,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

/** A named thing read out of a clause: a party, a defined term, a date, an amount. Anchored to its clause and offsets. */
export default defineObject({
  universalIdentifier: CLM_OBJECT.documentEntity,
  nameSingular: 'documentEntity',
  namePlural: 'documentEntities',
  labelSingular: 'Document fact',
  labelPlural: 'Document facts',
  description:
    'A fact the document states, read from a clause: a party, a defined term, a date, an amount, a duration, the governing law. Anchored to its clause with offsets, a normalised value and a confidence. Written only by the app.',
  icon: 'IconTags',
  disabledObjectPermissionActions: [
    'canUpdateObjectRecords',
    'canSoftDeleteObjectRecords',
    'canDestroyObjectRecords',
  ],
  labelIdentifierFieldMetadataUniversalIdentifier:
    'a5d18a89-3763-4ba7-bdc9-3d21dbcf2a62',
  fields: [
    {
      universalIdentifier: 'a5d18a89-3763-4ba7-bdc9-3d21dbcf2a62',
      type: FieldType.TEXT,
      name: 'name',
      label: 'Fact',
      icon: 'IconAbc',
    },
    {
      universalIdentifier: 'ac6d8f49-4df3-4cad-87ef-a02ee641eb22',
      type: FieldType.SELECT,
      name: 'entityType',
      label: 'Type',
      icon: 'IconTag',
      defaultValue: "'DEFINED_TERM'",
      options: [
        { value: 'PARTY', label: 'Party', position: 0, color: 'blue' },
        {
          value: 'DEFINED_TERM',
          label: 'Defined term',
          position: 1,
          color: 'gray',
        },
        { value: 'DATE', label: 'Date', position: 2, color: 'sky' },
        { value: 'AMOUNT', label: 'Amount', position: 3, color: 'green' },
        {
          value: 'DURATION',
          label: 'Duration',
          position: 4,
          color: 'turquoise',
        },
        {
          value: 'GOVERNING_LAW',
          label: 'Governing law',
          position: 5,
          color: 'violet',
        },
        { value: 'PLACE', label: 'Place', position: 6, color: 'mint' },
        { value: 'PERSON', label: 'Person', position: 7, color: 'pink' },
        { value: 'EMAIL', label: 'Email', position: 8, color: 'yellow' },
        { value: 'ADDRESS', label: 'Address', position: 9, color: 'orange' },
      ],
    },
    {
      universalIdentifier: 'eafbf349-7a5d-477a-8f38-52bdda3c1f92',
      type: FieldType.TEXT,
      name: 'value',
      label: 'Value',
      icon: 'IconQuote',
      description: 'As written in the document',
      isSearchable: true,
    },
    {
      universalIdentifier: 'fbcb9783-ea2c-4b07-90e0-36d4714dc4b9',
      type: FieldType.TEXT,
      name: 'aliases',
      label: 'Also referred to as',
      icon: 'IconTags',
      description:
        'Other ways the document refers to this entity, separated by " | " (a party\'s short name, its defined term, "the Supplier")',
      isSearchable: true,
    },
    {
      universalIdentifier: 'd9f70a19-3bda-433c-951e-855ab94bd3f7',
      type: FieldType.TEXT,
      name: 'normalizedValue',
      label: 'Normalised',
      icon: 'IconTransform',
      description: 'ISO date, currency and amount, days, or a cleaned name',
    },
    {
      universalIdentifier: 'c7dd59d2-ec26-4d2f-8d62-6d729ab6b31d',
      type: FieldType.TEXT,
      name: 'entityRole',
      label: 'Role',
      icon: 'IconUserCircle',
      description: "A party's short name (Supplier), or the term being defined",
    },
    {
      universalIdentifier: '51fbb915-3161-42cd-9149-f47a06be0af2',
      type: FieldType.NUMBER,
      name: 'charStart',
      label: 'Start',
      icon: 'IconArrowBarToDown',
      description: 'Character offset in the clause text',
      defaultValue: null,
      isNullable: true,
      universalSettings: { dataType: NumberDataType.INT },
    },
    {
      universalIdentifier: 'ee90a958-5fea-4d37-8b0b-ceb924fda09a',
      type: FieldType.NUMBER,
      name: 'charEnd',
      label: 'End',
      icon: 'IconArrowBarToDown',
      defaultValue: null,
      isNullable: true,
      universalSettings: { dataType: NumberDataType.INT },
    },
    {
      universalIdentifier: '2c0fa77a-45dc-4f0b-bfb0-eb5c7ececd86',
      type: FieldType.NUMBER,
      name: 'confidence',
      label: 'Confidence',
      icon: 'IconGauge',
      description: '0 to 1',
      defaultValue: null,
      isNullable: true,
      universalSettings: { dataType: NumberDataType.FLOAT },
    },
    {
      universalIdentifier: '1d0f1f8b-0596-440d-bb6b-686803fa79f9',
      type: FieldType.SELECT,
      name: 'source',
      label: 'Source',
      icon: 'IconRobot',
      defaultValue: "'RULES'",
      options: [
        { value: 'RULES', label: 'Rules', position: 0, color: 'gray' },
        { value: 'MODEL', label: 'Model', position: 1, color: 'violet' },
      ],
    },
    {
      universalIdentifier: 'aece9810-f8d9-4a01-b4b5-2b14a874d7b6',
      type: FieldType.RELATION,
      name: 'documentClause',
      label: 'Clause',
      icon: 'IconListNumbers',
      relationTargetObjectMetadataUniversalIdentifier:
        CLM_OBJECT.documentClause,
      relationTargetFieldMetadataUniversalIdentifier:
        'c472f2af-cd09-41bc-8412-4c991f8716b0',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.CASCADE,
        joinColumnName: 'documentClauseId',
      },
    },
    {
      universalIdentifier: 'f7ce27d9-38d0-4e6a-b2f4-c2620d148457',
      type: FieldType.RELATION,
      name: 'documentVersion',
      label: 'Document version',
      icon: 'IconVersions',
      relationTargetObjectMetadataUniversalIdentifier:
        CLM_OBJECT.documentVersion,
      relationTargetFieldMetadataUniversalIdentifier:
        '06191ba5-6307-46de-8a8f-5c987eee8512',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.CASCADE,
        joinColumnName: 'documentVersionId',
      },
    },
    {
      universalIdentifier: '3e977156-86b3-4ec5-8b36-28022444ed81',
      type: FieldType.RELATION,
      name: 'contract',
      label: 'Contract',
      icon: 'IconFileText',
      relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.contract,
      relationTargetFieldMetadataUniversalIdentifier:
        '574325d0-a6a8-4bed-94d6-1e7d34072acc',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.CASCADE,
        joinColumnName: 'contractId',
      },
    },
    {
      universalIdentifier: '35e35653-344a-438d-bdc5-8f7a4f693363',
      type: FieldType.RELATION,
      name: 'matter',
      label: 'Matter',
      icon: 'IconFolder',
      description:
        'The matter of the contract this fact belongs to, copied at write time so row-level rules (ethical walls) can be set on this object too.',
      relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.matter,
      relationTargetFieldMetadataUniversalIdentifier:
        '5bec4d0f-72a9-4f5c-9f10-05d5658414d0',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'matterId',
      },
    },
  ],
});
