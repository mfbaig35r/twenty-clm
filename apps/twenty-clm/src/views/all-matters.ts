import { defineView } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineView({
  universalIdentifier: '84c32692-7604-4095-b7c1-d2763cf10ed5',
  name: 'All matters',
  objectUniversalIdentifier: CLM_OBJECT.matter,
  type: 'TABLE',
  icon: 'IconTable',
  position: 0,
  fields: [
    {
      universalIdentifier: '816dc598-3e20-47c4-b65f-b6dcab97a016',
      fieldMetadataUniversalIdentifier: '258ef216-03bf-4edb-83bd-78913218fc27',
      position: 0,
      isVisible: true,
      size: 240,
    },
    {
      universalIdentifier: '9ec3e05e-8718-4a26-be31-e531bf176e45',
      fieldMetadataUniversalIdentifier: '0a560fe2-928b-4436-bd0d-3f46438705ee',
      position: 1,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: '31fc6964-2dff-440e-8d37-1a74ccc389ac',
      fieldMetadataUniversalIdentifier: '6d4ba885-7816-4ffc-a366-55f52f5813fa',
      position: 2,
      isVisible: true,
      size: 90,
    },
    {
      universalIdentifier: '89298aa7-6e9f-476c-b873-f1549150fa30',
      fieldMetadataUniversalIdentifier: '261a739f-4bdb-4490-a36b-2ea4f0004947',
      position: 3,
      isVisible: true,
      size: 300,
    },
  ],
});
