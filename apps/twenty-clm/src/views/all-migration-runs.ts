import { ViewSortDirection, defineView } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineView({
  universalIdentifier: '987a1022-18ca-4e64-b098-55e2ca03a2b6',
  name: 'Migration runs',
  objectUniversalIdentifier: CLM_OBJECT.migrationRun,
  type: 'TABLE',
  icon: 'IconFolderUp',
  position: 0,
  sorts: [
    {
      universalIdentifier: '9a74e0e9-3c54-49a1-bafe-880e12b63d82',
      fieldMetadataUniversalIdentifier: '72decbf9-e164-4227-93cf-af6b27491658',
      direction: ViewSortDirection.DESC,
    },
  ],
  fields: [
    {
      universalIdentifier: 'bce05705-c8e0-4bdc-874e-70e5852ffa22',
      fieldMetadataUniversalIdentifier: '96388d35-35d7-460d-b058-ef2f4bee53b8',
      position: 0,
      isVisible: true,
      size: 220,
    },
    {
      universalIdentifier: '0d3ff05c-f6ab-495e-97c9-66f3fbc417ec',
      fieldMetadataUniversalIdentifier: 'f6b94a1f-c2e0-4890-be40-74fdff1b9d77',
      position: 1,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: '33eb9db8-d62b-46a7-82bf-2f0beb4f4fef',
      fieldMetadataUniversalIdentifier: 'b1804033-a0e4-4fb1-9c16-6eb552b59d72',
      position: 2,
      isVisible: true,
      size: 240,
    },
    {
      universalIdentifier: 'f9959a6b-d7ea-4d4a-848c-684c3db555a9',
      fieldMetadataUniversalIdentifier: '7764080c-e23b-4614-a89b-c29a6fe0c5d8',
      position: 3,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: '36d87568-c0d7-4658-942e-24f808decc5d',
      fieldMetadataUniversalIdentifier: '44ceceab-b481-420c-8438-1fa00cee2488',
      position: 4,
      isVisible: true,
      size: 100,
    },
    {
      universalIdentifier: '52fdf0bd-32b7-418b-a5b8-581ddf113dd9',
      fieldMetadataUniversalIdentifier: '9d9139c1-e161-472b-835c-f6966682c1da',
      position: 5,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: '7f39d7c1-edea-4255-b247-ebf8222cd063',
      fieldMetadataUniversalIdentifier: '47db89d1-7c04-4354-8171-52c65f4809d1',
      position: 6,
      isVisible: true,
      size: 100,
    },
    {
      universalIdentifier: 'd8f65d45-010f-40dd-8c56-6a69f1e74923',
      fieldMetadataUniversalIdentifier: 'c76560dc-300a-4cbc-a3f0-33cc6d897e2d',
      position: 7,
      isVisible: true,
      size: 90,
    },
    {
      universalIdentifier: '063ef814-0362-435d-ac09-78218c03355f',
      fieldMetadataUniversalIdentifier: '72decbf9-e164-4227-93cf-af6b27491658',
      position: 8,
      isVisible: true,
      size: 170,
    },
    {
      universalIdentifier: 'af725750-0b51-4de1-b213-e6d280c39429',
      fieldMetadataUniversalIdentifier: 'd410595a-ca56-4362-8651-39adad5e2257',
      position: 10,
      isVisible: true,
      size: 90,
    },
    {
      universalIdentifier: 'c3bafe37-7e7c-44f5-bf5c-ba1fc78b54ad',
      fieldMetadataUniversalIdentifier: 'ad37b3a3-2b75-4feb-8e5c-400b3b2ab2c8',
      position: 11,
      isVisible: true,
      size: 100,
    },
    {
      universalIdentifier: '6023cbde-3a8e-44c2-afe2-204509ee09b4',
      fieldMetadataUniversalIdentifier: '05b9a85c-ff06-492f-a2aa-2872a5f47020',
      position: 12,
      isVisible: true,
      size: 130,
    },
  ],
});
