import {
  FieldType,
  NumberDataType,
  OnDeleteAction,
  RelationType,
  defineObject,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

/**
 * ADM-3: the append-only record of what happened to a contract's documents. Written only by the app,
 * never edited or deleted, hash-chained in sequence, and exported daily to the object-locked bucket.
 */
export default defineObject({
  universalIdentifier: CLM_OBJECT.documentEvent,
  nameSingular: 'documentEvent',
  namePlural: 'documentEvents',
  labelSingular: 'Document event',
  labelPlural: 'Document events',
  description:
    'Append-only audit event: who did what to which contract document, hash-chained and exported daily to write-once storage. Written only by the app.',
  icon: 'IconHistory',
  disabledObjectPermissionActions: [
    'canUpdateObjectRecords',
    'canSoftDeleteObjectRecords',
    'canDestroyObjectRecords',
  ],
  labelIdentifierFieldMetadataUniversalIdentifier:
    '4dae60df-281d-437e-a1f8-79e9cff7e80b',
  fields: [
    {
      universalIdentifier: '4dae60df-281d-437e-a1f8-79e9cff7e80b',
      type: FieldType.TEXT,
      name: 'name',
      label: 'Event',
      icon: 'IconAbc',
    },
    {
      universalIdentifier: '2d7f3ae3-6c74-4d61-8860-2afda645eb77',
      type: FieldType.SELECT,
      name: 'eventType',
      label: 'Type',
      icon: 'IconActivity',
      defaultValue: "'VERSION_CREATED'",
      options: [
        {
          value: 'VERSION_CREATED',
          label: 'Version created',
          position: 0,
          color: 'blue',
        },
        {
          value: 'VERSION_DOWNLOADED',
          label: 'Version downloaded',
          position: 1,
          color: 'sky',
        },
        {
          value: 'VERSION_VERIFIED',
          label: 'Version verified',
          position: 2,
          color: 'turquoise',
        },
        {
          value: 'EDITOR_OPENED',
          label: 'Editor opened',
          position: 3,
          color: 'iris',
        },
        {
          value: 'DRAFT_GENERATED',
          label: 'Draft generated',
          position: 4,
          color: 'violet',
        },
        {
          value: 'TEMPLATE_ATTACHED',
          label: 'Template attached',
          position: 5,
          color: 'purple',
        },
        {
          value: 'STATUS_CHANGED',
          label: 'Status changed',
          position: 6,
          color: 'yellow',
        },
        {
          value: 'INTAKE_ROUTED',
          label: 'Request routed',
          position: 7,
          color: 'orange',
        },
        {
          value: 'APPROVAL_REQUESTED',
          label: 'Approval requested',
          position: 8,
          color: 'pink',
        },
        {
          value: 'APPROVAL_DECIDED',
          label: 'Approval decided',
          position: 9,
          color: 'red',
        },
        {
          value: 'RENEWAL_DECIDED',
          label: 'Renewal decided',
          position: 10,
          color: 'green',
        },
        {
          value: 'OBLIGATION_UPDATED',
          label: 'Obligation updated',
          position: 11,
          color: 'mint',
        },
        {
          value: 'EXPORT_CREATED',
          label: 'External copy exported',
          position: 12,
          color: 'gray',
        },
        {
          value: 'LOG_EXPORTED',
          label: 'Log exported',
          position: 13,
          color: 'gray',
        },
        {
          value: 'EXTRACTION_PROPOSED',
          label: 'Extraction proposed',
          position: 14,
          color: 'violet',
        },
        {
          value: 'EXTRACTION_DECIDED',
          label: 'Extraction decided',
          position: 15,
          color: 'violet',
        },
        {
          value: 'REQUEST_RECEIVED',
          label: 'Request received',
          position: 16,
          color: 'orange',
        },
        {
          value: 'MODEL_CALL',
          label: 'Model call',
          position: 17,
          color: 'purple',
        },
        {
          value: 'COUNTERPARTY_MERGED',
          label: 'Counterparty merged',
          position: 18,
          color: 'turquoise',
        },
        {
          value: 'CLAUSES_RECUT',
          label: 'Clauses re-cut',
          position: 19,
          color: 'gray',
        },
        {
          value: 'COUNTERPARTY_LINKED',
          label: 'Counterparty linked',
          position: 20,
          color: 'turquoise',
        },
        {
          value: 'CONTRACTS_MERGED',
          label: 'Contracts merged',
          position: 21,
          color: 'purple',
        },
        {
          value: 'CONTRACT_LINKED',
          label: 'Contract linked',
          position: 22,
          color: 'purple',
        },
      ],
    },
    {
      universalIdentifier: '3c94c875-51b8-4dae-8b43-dbf06e72837f',
      type: FieldType.DATE_TIME,
      name: 'occurredAt',
      label: 'Occurred at',
      icon: 'IconClock',
      defaultValue: null,
      isNullable: true,
    },
    {
      universalIdentifier: 'e1087e9a-2208-4636-9e84-b1d5fa95800a',
      type: FieldType.TEXT,
      name: 'actor',
      label: 'Actor',
      icon: 'IconUser',
      description:
        'Workspace user id of the caller, or "application" for scheduled and system work',
    },
    {
      universalIdentifier: '791d42cd-d8af-421f-9db4-c303ed95b0cc',
      type: FieldType.TEXT,
      name: 'detail',
      label: 'Detail',
      icon: 'IconNotes',
      description: 'Small JSON object with the facts of the event',
    },
    {
      universalIdentifier: '89871c2c-a771-4349-9e38-04279f7dbf3b',
      type: FieldType.NUMBER,
      name: 'sequence',
      label: 'Sequence',
      icon: 'IconHash',
      description: 'Position in the workspace-wide chain',
      defaultValue: null,
      isNullable: true,
      isUnique: true,
      universalSettings: { dataType: NumberDataType.INT },
    },
    {
      universalIdentifier: '6d448163-ecaf-4041-af15-b76a7f6dfa7b',
      type: FieldType.TEXT,
      name: 'previousHash',
      label: 'Previous hash',
      icon: 'IconLink',
    },
    {
      universalIdentifier: '5498037e-f43a-4a09-aa05-27c3c5560f0b',
      type: FieldType.TEXT,
      name: 'hash',
      label: 'Hash',
      icon: 'IconFingerprint',
      description: 'SHA-256 over the previous hash and this event',
    },
    {
      universalIdentifier: '29552056-447d-4a99-b160-c3ecbfd636f1',
      type: FieldType.RELATION,
      name: 'contract',
      label: 'Contract',
      icon: 'IconFileText',
      relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.contract,
      relationTargetFieldMetadataUniversalIdentifier:
        '01ced4a6-ae82-4836-bb6d-fd0ed8927cb0',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'contractId',
      },
    },
    {
      universalIdentifier: 'feffada6-8af1-4ba7-a0de-92f795a0a368',
      type: FieldType.RELATION,
      name: 'documentVersion',
      label: 'Document version',
      icon: 'IconVersions',
      relationTargetObjectMetadataUniversalIdentifier:
        CLM_OBJECT.documentVersion,
      relationTargetFieldMetadataUniversalIdentifier:
        'ccd7e2aa-63c2-4d82-8f73-461201546871',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'documentVersionId',
      },
    },
  ],
});
