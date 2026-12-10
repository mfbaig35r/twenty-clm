import {
  FieldType,
  OnDeleteAction,
  RelationType,
  defineObject,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineObject({
  universalIdentifier: CLM_OBJECT.signatureRequest,
  nameSingular: 'signatureRequest',
  namePlural: 'signatureRequests',
  labelSingular: 'Signature request',
  labelPlural: 'Signature requests',
  description: 'An e-signature envelope for a final contract version.',
  icon: 'IconSignature',
  labelIdentifierFieldMetadataUniversalIdentifier:
    '7e7dd532-9942-4a81-b695-4de6077c417f',
  fields: [
    {
      universalIdentifier: '7e7dd532-9942-4a81-b695-4de6077c417f',
      type: FieldType.TEXT,
      name: 'name',
      label: 'Name',
      icon: 'IconAbc',
    },
    {
      universalIdentifier: '18294c07-b5f0-4818-9d11-8ff5c3a5d3b5',
      type: FieldType.SELECT,
      name: 'provider',
      label: 'Provider',
      icon: 'IconPlug',
      defaultValue: "'DOCUSIGN'",
      options: [
        { value: 'DOCUSIGN', label: 'Docusign', position: 0, color: 'blue' },
        { value: 'ADOBE_SIGN', label: 'Adobe Sign', position: 1, color: 'red' },
        { value: 'OTHER', label: 'Other', position: 2, color: 'gray' },
      ],
    },
    {
      universalIdentifier: '8788bd9f-4f9f-470a-b752-9079bb6ff8af',
      type: FieldType.SELECT,
      name: 'status',
      label: 'Status',
      icon: 'IconProgress',
      defaultValue: "'DRAFT'",
      options: [
        { value: 'DRAFT', label: 'Draft', position: 0, color: 'gray' },
        { value: 'SENT', label: 'Sent', position: 1, color: 'blue' },
        { value: 'COMPLETED', label: 'Completed', position: 2, color: 'green' },
        { value: 'DECLINED', label: 'Declined', position: 3, color: 'red' },
        { value: 'VOIDED', label: 'Voided', position: 4, color: 'brown' },
      ],
    },
    {
      universalIdentifier: 'a955373d-4ce8-4a3a-aa88-2005f8b30c59',
      type: FieldType.TEXT,
      name: 'envelopeId',
      label: 'Envelope ID',
      icon: 'IconMailbox',
    },
    {
      universalIdentifier: 'e50e4603-51b2-4db8-89c7-fc65f3881188',
      type: FieldType.RAW_JSON,
      name: 'signers',
      label: 'Signers',
      icon: 'IconUsers',
      defaultValue: null,
      isNullable: true,
    },
    {
      universalIdentifier: 'fefdbff8-eb48-4119-92fe-606676abf7c6',
      type: FieldType.DATE_TIME,
      name: 'sentAt',
      label: 'Sent at',
      icon: 'IconSend',
      defaultValue: null,
      isNullable: true,
    },
    {
      universalIdentifier: '9d7eb368-b3a8-442c-b382-326da8044506',
      type: FieldType.DATE_TIME,
      name: 'completedAt',
      label: 'Completed at',
      icon: 'IconClockCheck',
      defaultValue: null,
      isNullable: true,
    },
    {
      universalIdentifier: '6ad0ddcb-af2b-4627-9dc0-d729a28ecdfb',
      type: FieldType.TEXT,
      name: 'signedStorageKey',
      label: 'Signed copy storage key',
      icon: 'IconDatabase',
    },
    {
      universalIdentifier: '9efb150f-177b-4ba9-8a93-3785d13adaca',
      type: FieldType.RELATION,
      name: 'contract',
      label: 'Contract',
      icon: 'IconFileText',
      relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.contract,
      relationTargetFieldMetadataUniversalIdentifier:
        '6535c6a4-2e48-4965-88a2-1b80a70095ef',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.RESTRICT,
        joinColumnName: 'contractId',
      },
    },
    {
      universalIdentifier: 'd1dead94-ee2b-4792-ae00-4590c3239143',
      type: FieldType.RELATION,
      name: 'documentVersion',
      label: 'Version',
      icon: 'IconVersions',
      relationTargetObjectMetadataUniversalIdentifier:
        CLM_OBJECT.documentVersion,
      relationTargetFieldMetadataUniversalIdentifier:
        'aeec723c-de99-4c63-82d8-99b5f74d8304',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'documentVersionId',
      },
    },
  ],
});
