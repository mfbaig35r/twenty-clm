import {
  FieldType,
  NumberDataType,
  RelationType,
  defineObject,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export const NAME_FIELD_UNIVERSAL_IDENTIFIER =
  '96388d35-35d7-460d-b058-ef2f4bee53b8';

/**
 * One import of a folder or an old CLM's export into the repository, and its reconciliation: every file found is
 * a Migration Item with an outcome, so files in equal files accounted for. Written only by the app.
 */
export default defineObject({
  universalIdentifier: CLM_OBJECT.migrationRun,
  nameSingular: 'migrationRun',
  namePlural: 'migrationRuns',
  labelSingular: 'Migration run',
  labelPlural: 'Migration runs',
  description:
    'An import of a shared drive or an old CLM export, with every file it found accounted for. Written only by the app.',
  icon: 'IconFolderUp',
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
      label: 'Run',
      description: 'A name for the import, given by whoever ran it',
      icon: 'IconAbc',
    },
    {
      universalIdentifier: 'b1804033-a0e4-4fb1-9c16-6eb552b59d72',
      type: FieldType.TEXT,
      name: 'source',
      label: 'Source',
      icon: 'IconFolder',
      description:
        'The folder or export the files came from, as given to the migration tool',
    },
    {
      universalIdentifier: '35c2cea6-fbc9-465a-bf54-23c8ba7d285e',
      type: FieldType.SELECT,
      name: 'sourceKind',
      label: 'Kind of source',
      icon: 'IconFolders',
      description:
        'A folder of documents, or an export from another CLM (a spreadsheet of records with their files)',
      defaultValue: "'FOLDER'",
      options: [
        { value: 'FOLDER', label: 'Folder', position: 0, color: 'blue' },
        {
          value: 'CLM_EXPORT',
          label: 'CLM export',
          position: 1,
          color: 'purple',
        },
      ],
    },
    {
      universalIdentifier: 'f6b94a1f-c2e0-4890-be40-74fdff1b9d77',
      type: FieldType.SELECT,
      name: 'status',
      label: 'Status',
      icon: 'IconProgress',
      description:
        'Running until the tool finishes; a run that stopped part-way can be resumed',
      defaultValue: "'RUNNING'",
      options: [
        { value: 'RUNNING', label: 'Running', position: 0, color: 'sky' },
        {
          value: 'INTERRUPTED',
          label: 'Interrupted',
          position: 1,
          color: 'orange',
        },
        { value: 'FINISHED', label: 'Finished', position: 2, color: 'green' },
      ],
    },
    {
      universalIdentifier: '7764080c-e23b-4614-a89b-c29a6fe0c5d8',
      type: FieldType.NUMBER,
      name: 'filesFound',
      label: 'Files found',
      icon: 'IconHash',
      description:
        'Every file the tool found under the source, before anything was skipped',
      universalSettings: { dataType: NumberDataType.INT },
    },
    {
      universalIdentifier: '44ceceab-b481-420c-8438-1fa00cee2488',
      type: FieldType.NUMBER,
      name: 'created',
      label: 'Created',
      icon: 'IconHash',
      description: 'Files stored as a new contract and version',
      universalSettings: { dataType: NumberDataType.INT },
    },
    {
      universalIdentifier: '9d9139c1-e161-472b-835c-f6966682c1da',
      type: FieldType.NUMBER,
      name: 'duplicates',
      label: 'Duplicates',
      icon: 'IconHash',
      description:
        'Files with the same bytes as one already stored, linked to it rather than stored again',
      universalSettings: { dataType: NumberDataType.INT },
    },
    {
      universalIdentifier: '47db89d1-7c04-4354-8171-52c65f4809d1',
      type: FieldType.NUMBER,
      name: 'skipped',
      label: 'Skipped',
      icon: 'IconHash',
      description:
        'Files not imported, each with its reason (not a contract format, a system file)',
      universalSettings: { dataType: NumberDataType.INT },
    },
    {
      universalIdentifier: 'c76560dc-300a-4cbc-a3f0-33cc6d897e2d',
      type: FieldType.NUMBER,
      name: 'failed',
      label: 'Failed',
      icon: 'IconHash',
      description:
        'Files the tool could not import, each with its error; a resumed run tries them again',
      universalSettings: { dataType: NumberDataType.INT },
    },
    {
      universalIdentifier: 'd410595a-ca56-4362-8651-39adad5e2257',
      type: FieldType.NUMBER,
      name: 'readDone',
      label: 'Read',
      icon: 'IconBook',
      description:
        'Created files read in full: clauses, facts and, with a model configured, parties, digest, proposals and obligations',
      universalSettings: { dataType: NumberDataType.INT },
    },
    {
      universalIdentifier: 'ad37b3a3-2b75-4feb-8e5c-400b3b2ab2c8',
      type: FieldType.NUMBER,
      name: 'needsOcr',
      label: 'Need OCR',
      icon: 'IconBook',
      description:
        'Created files that are scans: stored, but nothing read until OCR',
      universalSettings: { dataType: NumberDataType.INT },
    },
    {
      universalIdentifier: '05b9a85c-ff06-492f-a2aa-2872a5f47020',
      type: FieldType.NUMBER,
      name: 'readFailed',
      label: 'Reading failed',
      icon: 'IconBook',
      description:
        'Created files whose reading failed; read the run again with retry to try them',
      universalSettings: { dataType: NumberDataType.INT },
    },
    {
      universalIdentifier: '72decbf9-e164-4227-93cf-af6b27491658',
      type: FieldType.DATE_TIME,
      name: 'startedAt',
      label: 'Started',
      icon: 'IconCalendarEvent',
      description: 'When the run started',
    },
    {
      universalIdentifier: 'f33dfa75-1d68-4911-93cd-596b89319728',
      type: FieldType.DATE_TIME,
      name: 'finishedAt',
      label: 'Finished',
      icon: 'IconCalendarCheck',
      description: 'When the run last finished',
    },
    {
      universalIdentifier: 'e067dcf2-f8b1-4d1c-913c-b5ffe9446b42',
      type: FieldType.TEXT,
      name: 'report',
      label: 'Reconciliation',
      icon: 'IconListCheck',
      description:
        'The reconciliation report: counts in and out, and every file not created, by name',
    },
    {
      universalIdentifier: 'ee9c6f75-3557-4478-a755-f55768e9dcbe',
      type: FieldType.TEXT,
      name: 'reviewLog',
      label: 'Review log',
      icon: 'IconClipboardCheck',
      description:
        'Each bulk acceptance after a sample check: the field, how many of the sample were right, how many were accepted after it, and by whom',
    },
    {
      universalIdentifier: 'fcd40ef6-c2ff-4217-8c4d-3c75b6469698',
      type: FieldType.RELATION,
      name: 'migrationItems',
      label: 'Files',
      icon: 'IconFiles',
      relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.migrationItem,
      relationTargetFieldMetadataUniversalIdentifier:
        '43b6703a-cca3-4b36-88f2-b03a65870ca4',
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    },
  ],
});
