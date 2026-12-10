import { defineView } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineView({
  universalIdentifier: '0fa65557-5f7f-4d95-8808-7e42dc0fb993',
  name: 'Clause library',
  objectUniversalIdentifier: CLM_OBJECT.clause,
  type: 'TABLE',
  icon: 'IconTable',
  position: 0,
  fields: [
    {
      universalIdentifier: '885519cf-a2bd-4e03-8400-e8784c08c636',
      fieldMetadataUniversalIdentifier: 'bc776ed0-5672-4805-b14e-f52d1900623f',
      position: 0,
      isVisible: true,
      size: 260,
    },
    {
      universalIdentifier: 'd55b98b8-3d9e-408d-be7b-4563a4a3ef34',
      fieldMetadataUniversalIdentifier: '3c551591-971e-44f9-adb7-3bc310f7fecb',
      position: 1,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: '0e88e7ed-5423-472e-b8af-cb9da52242f3',
      fieldMetadataUniversalIdentifier: 'b84dc0be-41e2-4991-8aab-b615db8baac0',
      position: 2,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: '2894fb02-e11d-41b5-8e10-c4f7b7ebe601',
      fieldMetadataUniversalIdentifier: 'b7b8b0a7-cc8c-4f59-8b8e-0bc9b56f0518',
      position: 3,
      isVisible: true,
      size: 90,
    },
    {
      universalIdentifier: 'a4bb75d6-55c7-4325-a7e3-c814a515319d',
      fieldMetadataUniversalIdentifier: '822bcfca-1e40-4338-a610-73d92b279b0d',
      position: 4,
      isVisible: true,
      size: 300,
    },
  ],
});
