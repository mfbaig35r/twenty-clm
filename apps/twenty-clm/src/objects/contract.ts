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
  universalIdentifier: CLM_OBJECT.contract,
  nameSingular: 'contract',
  namePlural: 'contracts',
  labelSingular: 'Contract',
  labelPlural: 'Contracts',
  description:
    'A contract moving through intake, drafting, negotiation, approval, signature and post-signature.',
  icon: 'IconFileText',
  labelIdentifierFieldMetadataUniversalIdentifier:
    'd125d7e8-729f-4733-a96b-46ad9a840bf9',
  fields: [
    {
      universalIdentifier: 'd125d7e8-729f-4733-a96b-46ad9a840bf9',
      type: FieldType.TEXT,
      name: 'name',
      label: 'Title',
      icon: 'IconAbc',
    },
    {
      universalIdentifier: 'a7caf847-d4d5-4642-ba31-4f0f7329b15a',
      type: FieldType.SELECT,
      name: 'contractType',
      label: 'Type',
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
      universalIdentifier: 'c9f0ef7f-8cbd-4a60-b8ea-ac0491a5a380',
      type: FieldType.SELECT,
      name: 'status',
      label: 'Status',
      icon: 'IconProgress',
      defaultValue: "'REQUESTED'",
      options: [
        { value: 'REQUESTED', label: 'Requested', position: 0, color: 'gray' },
        { value: 'DRAFT', label: 'Draft', position: 1, color: 'sky' },
        {
          value: 'IN_NEGOTIATION',
          label: 'In negotiation',
          position: 2,
          color: 'blue',
        },
        {
          value: 'PENDING_APPROVAL',
          label: 'Pending approval',
          position: 3,
          color: 'amber',
        },
        { value: 'APPROVED', label: 'Approved', position: 4, color: 'lime' },
        {
          value: 'OUT_FOR_SIGNATURE',
          label: 'Out for signature',
          position: 5,
          color: 'orange',
        },
        { value: 'SIGNED', label: 'Signed', position: 6, color: 'green' },
        { value: 'ACTIVE', label: 'Active', position: 7, color: 'jade' },
        { value: 'EXPIRING', label: 'Expiring', position: 8, color: 'yellow' },
        { value: 'RENEWED', label: 'Renewed', position: 9, color: 'mint' },
        {
          value: 'TERMINATED',
          label: 'Terminated',
          position: 10,
          color: 'red',
        },
        { value: 'EXPIRED', label: 'Expired', position: 11, color: 'brown' },
      ],
    },
    {
      universalIdentifier: '617ed0a5-9862-473c-8f9c-70eb04092ac1',
      type: FieldType.CURRENCY,
      name: 'value',
      label: 'Value',
      icon: 'IconCoin',
      defaultValue: null,
      isNullable: true,
    },
    {
      universalIdentifier: '77a77260-f09b-4f1f-8a41-9d00db4a11a4',
      type: FieldType.DATE,
      name: 'effectiveDate',
      label: 'Effective date',
      icon: 'IconCalendarEvent',
      defaultValue: null,
      isNullable: true,
    },
    {
      universalIdentifier: '0040feea-4300-403e-b35f-7c16002df5dd',
      type: FieldType.DATE,
      name: 'endDate',
      label: 'End date',
      icon: 'IconCalendarOff',
      defaultValue: null,
      isNullable: true,
    },
    {
      universalIdentifier: 'c731d044-59df-4f25-9377-c714eef8f470',
      type: FieldType.NUMBER,
      name: 'noticePeriodDays',
      label: 'Notice period (days)',
      icon: 'IconBellRinging',
      defaultValue: null,
      isNullable: true,
      universalSettings: { dataType: NumberDataType.INT },
    },
    {
      universalIdentifier: '8ef7aa71-28b7-4a2f-a5bd-9c359fdd13e7',
      type: FieldType.BOOLEAN,
      name: 'autoRenew',
      label: 'Auto-renews',
      icon: 'IconRefresh',
      defaultValue: false,
    },
    {
      universalIdentifier: 'dd5be2fe-fbf6-46fd-9b82-093f9cb489e6',
      type: FieldType.TEXT,
      name: 'governingLaw',
      label: 'Governing law',
      icon: 'IconScale',
    },
    {
      universalIdentifier: '4a25065b-6c3b-45e0-a8b6-d6e451af6d07',
      type: FieldType.TEXT,
      name: 'summary',
      label: 'Summary',
      icon: 'IconNotes',
      isSearchable: true,
      universalSettings: { displayedMaxRows: 6 },
    },
    {
      universalIdentifier: 'b2b8ffd0-e5ef-4af1-8418-03ead9e3a944',
      type: FieldType.RELATION,
      name: 'counterparty',
      label: 'Counterparty',
      icon: 'IconBuilding',
      relationTargetObjectMetadataUniversalIdentifier:
        STANDARD_OBJECT.company.universalIdentifier,
      relationTargetFieldMetadataUniversalIdentifier:
        'c988d1ae-8f94-4a79-8977-298a14e9fc57',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'counterpartyId',
      },
    },
    {
      universalIdentifier: '0efadaaf-3e40-4e69-80d2-a65da05e87aa',
      type: FieldType.RELATION,
      name: 'counterpartyContact',
      label: 'Counterparty contact',
      icon: 'IconUser',
      relationTargetObjectMetadataUniversalIdentifier:
        STANDARD_OBJECT.person.universalIdentifier,
      relationTargetFieldMetadataUniversalIdentifier:
        'edc51247-4186-4b2f-bf83-24e3c17fec72',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'counterpartyContactId',
      },
    },
    {
      universalIdentifier: 'da2612ff-724c-4a55-b590-18ecb005aa35',
      type: FieldType.RELATION,
      name: 'owner',
      label: 'Owner',
      icon: 'IconUserCircle',
      relationTargetObjectMetadataUniversalIdentifier:
        STANDARD_OBJECT.workspaceMember.universalIdentifier,
      relationTargetFieldMetadataUniversalIdentifier:
        'a560b898-828f-4779-8c96-ae3137f21fc3',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'ownerId',
      },
    },
    {
      universalIdentifier: '484fec0c-c439-4f6c-94d9-9a65e0df914e',
      type: FieldType.RELATION,
      name: 'template',
      label: 'Template',
      icon: 'IconTemplate',
      relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.template,
      relationTargetFieldMetadataUniversalIdentifier:
        '3d6cc9c8-e9d9-41c5-b6a9-d097e2dcdf3c',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'templateId',
      },
    },
    {
      universalIdentifier: '457ab258-1311-4d72-a95b-e1c4e3d98aa4',
      type: FieldType.RELATION,
      name: 'matter',
      label: 'Matter',
      icon: 'IconFolder',
      relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.matter,
      relationTargetFieldMetadataUniversalIdentifier:
        '159e5f38-767f-429c-9b4a-c39a4691a919',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'matterId',
      },
    },
    {
      universalIdentifier: 'db47dce0-8eef-4e9b-94fa-48f1fefeaed6',
      type: FieldType.RELATION,
      name: 'documentVersions',
      label: 'Versions',
      icon: 'IconVersions',
      relationTargetObjectMetadataUniversalIdentifier:
        CLM_OBJECT.documentVersion,
      relationTargetFieldMetadataUniversalIdentifier:
        'b36caf0a-2f23-4a7d-a8ac-9da6e07cfabb',
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    },
    {
      universalIdentifier: 'ca743ec2-c1ab-4b51-b070-7079c77645fe',
      type: FieldType.RELATION,
      name: 'obligations',
      label: 'Obligations',
      icon: 'IconChecklist',
      relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.obligation,
      relationTargetFieldMetadataUniversalIdentifier:
        '2c1e9312-4d4a-4977-9d14-ce62880053e8',
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    },
    {
      universalIdentifier: '936c311e-5294-4526-b034-ce3028aa969e',
      type: FieldType.RELATION,
      name: 'approvals',
      label: 'Approvals',
      icon: 'IconCircleCheck',
      relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.approval,
      relationTargetFieldMetadataUniversalIdentifier:
        'e796e5ef-2eb8-4630-8d43-1da5c9038866',
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    },
    {
      universalIdentifier: '6535c6a4-2e48-4965-88a2-1b80a70095ef',
      type: FieldType.RELATION,
      name: 'signatureRequests',
      label: 'Signature requests',
      icon: 'IconSignature',
      relationTargetObjectMetadataUniversalIdentifier:
        CLM_OBJECT.signatureRequest,
      relationTargetFieldMetadataUniversalIdentifier:
        '9efb150f-177b-4ba9-8a93-3785d13adaca',
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    },
    {
      universalIdentifier: '01ced4a6-ae82-4836-bb6d-fd0ed8927cb0',
      type: FieldType.RELATION,
      name: 'documentEvents',
      label: 'Document events',
      icon: 'IconHistory',
      relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.documentEvent,
      relationTargetFieldMetadataUniversalIdentifier:
        '29552056-447d-4a99-b160-c3ecbfd636f1',
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    },
    {
      universalIdentifier: '1b152339-7fed-49da-ab63-0f60dde97b98',
      type: FieldType.RELATION,
      name: 'extractionProposals',
      label: 'Extraction proposals',
      icon: 'IconSparkles',
      relationTargetObjectMetadataUniversalIdentifier:
        CLM_OBJECT.extractionProposal,
      relationTargetFieldMetadataUniversalIdentifier:
        '1a1da19f-0552-4b15-aa0a-5b4fe04059ae',
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    },
    {
      universalIdentifier: '2a6cc8b5-48f0-45ac-bfaf-99b0c2a5f441',
      type: FieldType.RELATION,
      name: 'documentClauses',
      label: 'Document clauses',
      icon: 'IconListNumbers',
      relationTargetObjectMetadataUniversalIdentifier:
        CLM_OBJECT.documentClause,
      relationTargetFieldMetadataUniversalIdentifier:
        'c29be6e1-d919-436f-a5c2-b39fe0cb1c5f',
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    },
    {
      universalIdentifier: '574325d0-a6a8-4bed-94d6-1e7d34072acc',
      type: FieldType.RELATION,
      name: 'documentEntities',
      label: 'Document facts',
      icon: 'IconTags',
      relationTargetObjectMetadataUniversalIdentifier:
        CLM_OBJECT.documentEntity,
      relationTargetFieldMetadataUniversalIdentifier:
        '3e977156-86b3-4ec5-8b36-28022444ed81',
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    },
    {
      universalIdentifier: '7abf8aaa-2d88-43dd-b7b5-63e5ba6e51dc',
      type: FieldType.TEXT,
      name: 'digest',
      label: 'Digest',
      icon: 'IconAlignLeft',
      description:
        'A short model-written summary of the latest document: who, what, how long, how much, how it ends, which law. Every sentence cites the clause it rests on as [§path].',
      isSearchable: true,
      universalSettings: { displayedMaxRows: 8 },
    },
    {
      universalIdentifier: 'c4f3dee3-e126-4e26-8256-a9a8f0586837',
      type: FieldType.RELATION,
      name: 'migrationItems',
      label: 'Migration items',
      icon: 'IconFolderUp',
      relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.migrationItem,
      relationTargetFieldMetadataUniversalIdentifier:
        'fbb12faa-245a-4832-b4b1-543e025dfbd7',
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    },
    {
      universalIdentifier: '8c1d3696-a44d-4357-b93f-fe55d1edee9e',
      type: FieldType.RELATION,
      name: 'parentContract',
      label: 'Parent contract',
      icon: 'IconHierarchy',
      description:
        'The agreement this one amends or works under: an amendment, a statement of work, an order form. Set when a person confirms it.',
      relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.contract,
      relationTargetFieldMetadataUniversalIdentifier:
        'ec9507c7-708b-495c-982f-a48c9669de27',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'parentContractId',
      },
    },
    {
      universalIdentifier: 'ec9507c7-708b-495c-982f-a48c9669de27',
      type: FieldType.RELATION,
      name: 'childContracts',
      label: 'Amendments and related',
      icon: 'IconHierarchy2',
      description:
        'Amendments, statements of work and orders that name this agreement as their parent',
      relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.contract,
      relationTargetFieldMetadataUniversalIdentifier:
        '8c1d3696-a44d-4357-b93f-fe55d1edee9e',
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    },
  ],
});
