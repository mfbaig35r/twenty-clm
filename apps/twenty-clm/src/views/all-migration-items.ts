import { defineView } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineView({
  universalIdentifier: '51e8969e-3dcf-4e01-858a-30ae16529748',
  name: 'Migration items',
  objectUniversalIdentifier: CLM_OBJECT.migrationItem,
  type: 'TABLE',
  icon: 'IconFiles',
  position: 0,
  fields: [
    {
      universalIdentifier: '51a558a2-5701-4bfe-8ae7-c8ffe029aeaa',
      fieldMetadataUniversalIdentifier: 'c8430552-53be-4e17-8347-2821e24a0c69',
      position: 0,
      isVisible: true,
      size: 320,
    },
    {
      universalIdentifier: '39db60fb-b6cf-4178-9b6d-0a4f3c6de067',
      fieldMetadataUniversalIdentifier: '86561864-deda-4c42-9fd1-769725e9190f',
      position: 1,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: '81b75c95-fc4e-40f4-a00c-6aec3926f058',
      fieldMetadataUniversalIdentifier: 'afc2e260-3235-4052-b7c4-b741bdbfdecd',
      position: 2,
      isVisible: true,
      size: 140,
    },
    {
      universalIdentifier: 'ad7225cf-cdba-4767-a956-2b9419d83365',
      fieldMetadataUniversalIdentifier: 'e5e14c9b-1efc-4175-a5b1-1d81d50c9042',
      position: 3,
      isVisible: true,
      size: 300,
    },
    {
      universalIdentifier: '77eed5ce-abbf-4d88-95d6-fb3f71e4cb79',
      fieldMetadataUniversalIdentifier: 'fbb12faa-245a-4832-b4b1-543e025dfbd7',
      position: 4,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: '870e11ed-cdf6-4816-a597-b1af38e1002c',
      fieldMetadataUniversalIdentifier: '43b6703a-cca3-4b36-88f2-b03a65870ca4',
      position: 5,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: '8818a7fc-331d-40e5-8678-1cf2d4fbc64b',
      fieldMetadataUniversalIdentifier: '7cba6625-b067-4746-a24a-278526b9f841',
      position: 6,
      isVisible: true,
      size: 140,
    },
    {
      universalIdentifier: '9ebd4654-48bb-4c4c-ac43-a26f332b0d3e',
      fieldMetadataUniversalIdentifier: 'a2bc2b18-6a11-4ca1-bf0f-5c54e0293c11',
      position: 7,
      isVisible: true,
      size: 280,
    },
  ],
});
