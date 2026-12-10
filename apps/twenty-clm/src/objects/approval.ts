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
  universalIdentifier: CLM_OBJECT.approval,
  nameSingular: 'approval',
  namePlural: 'approvals',
  labelSingular: 'Approval',
  labelPlural: 'Approvals',
  description: 'An approval step on a contract version.',
  icon: 'IconCircleCheck',
  labelIdentifierFieldMetadataUniversalIdentifier:
    'bb3460f8-e6b6-4458-9520-84ca52fa9f18',
  fields: [
    {
      universalIdentifier: 'bb3460f8-e6b6-4458-9520-84ca52fa9f18',
      type: FieldType.TEXT,
      name: 'name',
      label: 'Name',
      icon: 'IconAbc',
    },
    {
      universalIdentifier: '67503cab-218a-48c5-8c2a-760f59cdce4d',
      type: FieldType.NUMBER,
      name: 'step',
      label: 'Step',
      icon: 'IconListNumbers',
      defaultValue: null,
      isNullable: true,
      universalSettings: { dataType: NumberDataType.INT },
    },
    {
      universalIdentifier: '7e81bc71-a782-4876-8c33-e494a53639c3',
      type: FieldType.SELECT,
      name: 'decision',
      label: 'Decision',
      icon: 'IconGavel',
      defaultValue: "'PENDING'",
      options: [
        { value: 'PENDING', label: 'Pending', position: 0, color: 'amber' },
        { value: 'APPROVED', label: 'Approved', position: 1, color: 'green' },
        { value: 'REJECTED', label: 'Rejected', position: 2, color: 'red' },
      ],
    },
    {
      universalIdentifier: '75034b3e-8465-44e7-a475-c6998af895b9',
      type: FieldType.TEXT,
      name: 'comment',
      label: 'Comment',
      icon: 'IconMessage',
      universalSettings: { displayedMaxRows: 4 },
    },
    {
      universalIdentifier: 'd42eb3d5-536d-4941-942d-fd003ca9512f',
      type: FieldType.DATE_TIME,
      name: 'decidedAt',
      label: 'Decided at',
      icon: 'IconClockCheck',
      defaultValue: null,
      isNullable: true,
    },
    {
      universalIdentifier: 'e796e5ef-2eb8-4630-8d43-1da5c9038866',
      type: FieldType.RELATION,
      name: 'contract',
      label: 'Contract',
      icon: 'IconFileText',
      relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.contract,
      relationTargetFieldMetadataUniversalIdentifier:
        '936c311e-5294-4526-b034-ce3028aa969e',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.RESTRICT,
        joinColumnName: 'contractId',
      },
    },
    {
      universalIdentifier: '917fd00d-9e78-42db-90c9-f3ca4d739117',
      type: FieldType.RELATION,
      name: 'documentVersion',
      label: 'Version',
      icon: 'IconVersions',
      relationTargetObjectMetadataUniversalIdentifier:
        CLM_OBJECT.documentVersion,
      relationTargetFieldMetadataUniversalIdentifier:
        '2492d71f-435a-4b27-8501-d968c5f10b31',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'documentVersionId',
      },
    },
    {
      universalIdentifier: '1203fdd6-01bf-4681-9efd-dfd124066559',
      type: FieldType.RELATION,
      name: 'approver',
      label: 'Approver',
      icon: 'IconUserCircle',
      relationTargetObjectMetadataUniversalIdentifier:
        STANDARD_OBJECT.workspaceMember.universalIdentifier,
      relationTargetFieldMetadataUniversalIdentifier:
        'aaea6475-9e4b-48c1-ac93-59e4fa0b06e6',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'approverId',
      },
    },
  ],
});
