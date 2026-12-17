import {
  FieldType,
  NumberDataType,
  OnDeleteAction,
  RelationType,
  defineObject,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export const NAME_FIELD_UNIVERSAL_IDENTIFIER =
  'c8430552-53be-4e17-8347-2821e24a0c69';

/** One file a migration run found, and what became of it. Written only by the app. */
export default defineObject({
  universalIdentifier: CLM_OBJECT.migrationItem,
  nameSingular: 'migrationItem',
  namePlural: 'migrationItems',
  labelSingular: 'Migration item',
  labelPlural: 'Migration items',
  description:
    'One file a migration run found: its path, fingerprint and outcome, linked to the contract and version it became. Written only by the app.',
  icon: 'IconFile',
  disabledObjectPermissionActions: [
    'canUpdateObjectRecords',
    'canSoftDeleteObjectRecords',
    'canDestroyObjectRecords',
  ],
  labelIdentifierFieldMetadataUniversalIdentifier:
    NAME_FIELD_UNIVERSAL_IDENTIFIER,
  fields: [
    {
      universalIdentifier: NAME_FIELD_UNIVERSAL_IDENTIFIER,
      type: FieldType.TEXT,
      name: 'name',
      label: 'File',
      description: 'The path of the file under the run source',
      icon: 'IconFile',
    },
    {
      universalIdentifier: '43b6703a-cca3-4b36-88f2-b03a65870ca4',
      type: FieldType.RELATION,
      name: 'migrationRun',
      label: 'Run',
      icon: 'IconFolderUp',
      description: 'The run that found the file',
      relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.migrationRun,
      relationTargetFieldMetadataUniversalIdentifier:
        'fcd40ef6-c2ff-4217-8c4d-3c75b6469698',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.CASCADE,
        joinColumnName: 'migrationRunId',
      },
    },
    {
      universalIdentifier: 'd087dec2-d58d-434c-ba80-798f01848e19',
      type: FieldType.TEXT,
      name: 'sha256',
      label: 'SHA-256',
      icon: 'IconFingerprint',
      description:
        'Hash of the file bytes; the same hash as a stored version means a duplicate',
    },
    {
      universalIdentifier: '3f14b500-59b4-4d24-945f-842328b2605d',
      type: FieldType.NUMBER,
      name: 'sizeBytes',
      label: 'Size (bytes)',
      icon: 'IconHash',
      description: 'Size of the file',
      universalSettings: { dataType: NumberDataType.INT },
    },
    {
      universalIdentifier: '2d8f5dc0-a60e-4310-8b9c-699d45b85fae',
      type: FieldType.TEXT,
      name: 'contentType',
      label: 'Content type',
      icon: 'IconFileDescription',
      description: 'The file type the tool read from its extension',
    },
    {
      universalIdentifier: 'afc2e260-3235-4052-b7c4-b741bdbfdecd',
      type: FieldType.SELECT,
      name: 'reading',
      label: 'Read as',
      icon: 'IconEye',
      description:
        'How the file can be read: a Word document, a PDF with a text layer, a scan that needs OCR, or not at all',
      options: [
        { value: 'WORD', label: 'Word document', position: 0, color: 'blue' },
        {
          value: 'PDF_TEXT',
          label: 'PDF with text',
          position: 1,
          color: 'green',
        },
        {
          value: 'PDF_SCAN',
          label: 'Scanned PDF',
          position: 2,
          color: 'orange',
        },
        { value: 'OTHER', label: 'Not readable', position: 3, color: 'gray' },
      ],
    },
    {
      universalIdentifier: '86561864-deda-4c42-9fd1-769725e9190f',
      type: FieldType.SELECT,
      name: 'outcome',
      label: 'Outcome',
      icon: 'IconCircleCheck',
      description: 'What became of the file',
      options: [
        { value: 'CREATED', label: 'Created', position: 0, color: 'green' },
        { value: 'DUPLICATE', label: 'Duplicate', position: 1, color: 'sky' },
        { value: 'SKIPPED', label: 'Skipped', position: 2, color: 'gray' },
        { value: 'FAILED', label: 'Failed', position: 3, color: 'red' },
      ],
    },
    {
      universalIdentifier: 'e5e14c9b-1efc-4175-a5b1-1d81d50c9042',
      type: FieldType.TEXT,
      name: 'reason',
      label: 'Reason',
      icon: 'IconInfoCircle',
      description:
        'Why the file was skipped, which file it duplicates, or the error',
    },
    {
      universalIdentifier: '7cba6625-b067-4746-a24a-278526b9f841',
      type: FieldType.SELECT,
      name: 'readStatus',
      label: 'Reading',
      icon: 'IconBook',
      description:
        'For a created file: waiting to be read, read (clauses, parties, digest, proposals, obligations), clauses only (no model configured), needs OCR (a scan), or failed (see the note)',
      options: [
        { value: 'PENDING', label: 'Waiting', position: 0, color: 'gray' },
        { value: 'READ', label: 'Read', position: 1, color: 'green' },
        {
          value: 'CLAUSES_ONLY',
          label: 'Clauses only',
          position: 2,
          color: 'sky',
        },
        {
          value: 'NEEDS_OCR',
          label: 'Needs OCR',
          position: 3,
          color: 'orange',
        },
        { value: 'FAILED', label: 'Reading failed', position: 4, color: 'red' },
      ],
    },
    {
      universalIdentifier: 'a2bc2b18-6a11-4ca1-bf0f-5c54e0293c11',
      type: FieldType.TEXT,
      name: 'readNote',
      label: 'Reading note',
      icon: 'IconNote',
      description:
        'What reading found or why it stopped: clause and fact counts, a failed model step, the error',
    },
    {
      universalIdentifier: 'fbb12faa-245a-4832-b4b1-543e025dfbd7',
      type: FieldType.RELATION,
      name: 'contract',
      label: 'Contract',
      icon: 'IconFileText',
      description: 'The contract the file became, or the one it duplicates',
      relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.contract,
      relationTargetFieldMetadataUniversalIdentifier:
        'c4f3dee3-e126-4e26-8256-a9a8f0586837',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'contractId',
      },
    },
    {
      universalIdentifier: 'aa1930ab-f5c1-4ddc-ad1a-aab57af45ca9',
      type: FieldType.RELATION,
      name: 'documentVersion',
      label: 'Document version',
      icon: 'IconVersions',
      description:
        'The version the file became, or the stored version with the same bytes',
      relationTargetObjectMetadataUniversalIdentifier:
        CLM_OBJECT.documentVersion,
      relationTargetFieldMetadataUniversalIdentifier:
        'a5182c7c-a1a4-4162-9708-adbfdd110afa',
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'documentVersionId',
      },
    },
  ],
});
