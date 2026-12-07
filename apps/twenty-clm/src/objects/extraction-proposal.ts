import {
  FieldType,
  NumberDataType,
  OnDeleteAction,
  RelationType,
  defineObject,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

/**
 * AI-1: a value a model (or the built-in heuristics) read out of a document, shown beside the current
 * value for a person to accept or reject. Written by the app; nothing reaches a contract field without a click.
 */
export default defineObject({
  universalIdentifier: CLM_OBJECT.extractionProposal,
  nameSingular: 'extractionProposal',
  namePlural: 'extractionProposals',
  labelSingular: 'Extraction proposal',
  labelPlural: 'Extraction proposals',
  description:
    'A contract field value proposed from a document, with confidence and the quote it came from. Accepted or rejected by a person; never written automatically.',
  icon: 'IconSparkles',
  disabledObjectPermissionActions: [
    'canUpdateObjectRecords',
    'canSoftDeleteObjectRecords',
    'canDestroyObjectRecords',
  ],
  labelIdentifierFieldMetadataUniversalIdentifier:
    '3d4cb334-70eb-4fb4-bfea-295151efd389',
  fields: [
    {
      universalIdentifier: '3d4cb334-70eb-4fb4-bfea-295151efd389',
      type: FieldType.TEXT,
      name: 'name',
      label: 'Proposal',
      icon: 'IconAbc',
    },
    {
      universalIdentifier: 'b2b2c2c0-15e8-4e3e-9660-78da60587853',
      type: FieldType.TEXT,
      name: 'contractField',
      label: 'Contract field',
      icon: 'IconColumns',
      description:
        'API name of the contract field, e.g. endDate, governingLaw, counterpartyName',
    },
    {
      universalIdentifier: '2705016f-aad5-43a3-9d04-1c108c4ee264',
      type: FieldType.TEXT,
      name: 'proposedValue',
      label: 'Proposed value',
      icon: 'IconSparkles',
    },
    {
      universalIdentifier: 'a4f98088-3dfa-4e8f-909a-d4c65de59c4e',
      type: FieldType.TEXT,
      name: 'currentValue',
      label: 'Current value',
      icon: 'IconFileText',
      description: 'What the contract held when the proposal was made',
    },
    {
      universalIdentifier: '2ee26620-d854-4a07-a5b0-3ee987e14a61',
      type: FieldType.NUMBER,
      name: 'confidence',
      label: 'Confidence',
      icon: 'IconGauge',
      description: '0 to 1, as reported by the provider',
      defaultValue: null,
      isNullable: true,
      universalSettings: { dataType: NumberDataType.FLOAT },
    },
    {
      universalIdentifier: 'c5769658-f2bf-46c1-9460-0808788ba0aa',
      type: FieldType.TEXT,
      name: 'quote',
      label: 'Quote',
      icon: 'IconBlockquote',
      description: 'The passage the value was read from',
    },
    {
      universalIdentifier: '56b392c3-53da-4288-a102-d28b6a323e03',
      type: FieldType.SELECT,
      name: 'status',
      label: 'Status',
      icon: 'IconProgressCheck',
      defaultValue: "'PROPOSED'",
      options: [
        { value: 'PROPOSED', label: 'Proposed', position: 0, color: 'yellow' },
        { value: 'ACCEPTED', label: 'Accepted', position: 1, color: 'green' },
        { value: 'REJECTED', label: 'Rejected', position: 2, color: 'gray' },
      ],
    },
    {
      universalIdentifier: '36806b62-3caf-4109-a5cb-52fdf3c48cc3',
      type: FieldType.TEXT,
      name: 'provider',
      label: 'Provider',
      icon: 'IconRobot',
    },
    {
      universalIdentifier: '643d4c4e-5181-4aa2-957b-6388d8c716cb',
      type: FieldType.TEXT,
      name: 'model',
      label: 'Model',
      icon: 'IconCpu',
    },
    {
      universalIdentifier: '69b96ffa-d675-42af-befe-dd4634580655',
      type: FieldType.DATE_TIME,
      name: 'decidedAt',
      label: 'Decided at',
      icon: 'IconClock',
      defaultValue: null,
      isNullable: true,
    },
    {
      universalIdentifier: '1a1da19f-0552-4b15-aa0a-5b4fe04059ae',
      type: FieldType.RELATION,
      name: 'contract',
      label: 'Contract',
      icon: 'IconFileText',
      relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.contract,
      relationTargetFieldMetadataUniversalIdentifier:
        '1b152339-7fed-49da-ab63-0f60dde97b98',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.CASCADE,
        joinColumnName: 'contractId',
      },
    },
    {
      universalIdentifier: '23ce51f6-df31-4cbd-a7fb-0c43f83565f9',
      type: FieldType.RELATION,
      name: 'documentVersion',
      label: 'Document version',
      icon: 'IconVersions',
      relationTargetObjectMetadataUniversalIdentifier:
        CLM_OBJECT.documentVersion,
      relationTargetFieldMetadataUniversalIdentifier:
        'c2170433-6253-40fe-8019-efba99068a9b',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'documentVersionId',
      },
    },
    {
      universalIdentifier: '22b86a07-9c00-49ee-96ee-5bee530a7c3e',
      type: FieldType.RELATION,
      name: 'documentClause',
      label: 'Clause',
      icon: 'IconListNumbers',
      description:
        'The clause the value was read from, when the version has been cut into clauses',
      relationTargetObjectMetadataUniversalIdentifier:
        CLM_OBJECT.documentClause,
      relationTargetFieldMetadataUniversalIdentifier:
        '79528d05-81a5-454a-aced-1d430d05c5d7',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'documentClauseId',
      },
    },
    {
      universalIdentifier: '77010b8e-d91c-4061-be11-cbd6863cbbd2',
      type: FieldType.SELECT,
      name: 'verification',
      label: 'Cross-check',
      icon: 'IconChecklist',
      description:
        'Whether the value was found among the facts read from the cited clause by the rules',
      defaultValue: "'NOT_CHECKED'",
      options: [
        { value: 'VERIFIED', label: 'Verified', position: 0, color: 'green' },
        {
          value: 'UNVERIFIED',
          label: 'Unverified',
          position: 1,
          color: 'orange',
        },
        {
          value: 'NOT_CHECKED',
          label: 'Not checked',
          position: 2,
          color: 'gray',
        },
      ],
    },
    {
      universalIdentifier: 'f5bdab4f-e555-47e9-a83d-5d12904e842a',
      type: FieldType.BOOLEAN,
      name: 'autoAccepted',
      label: 'Auto-accepted',
      icon: 'IconBolt',
      description:
        'Accepted by the app under the auto-accept setting (empty field, verified, confident), not by a person',
      defaultValue: false,
    },
  ],
});
