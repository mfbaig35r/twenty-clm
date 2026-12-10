import { defineView } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineView({
  universalIdentifier: 'ca1c924c-4ac9-475e-a709-d45eda7520b7',
  name: 'Extraction proposals',
  objectUniversalIdentifier: CLM_OBJECT.extractionProposal,
  type: 'TABLE',
  icon: 'IconSparkles',
  position: 0,
  fields: [
    {
      universalIdentifier: 'd533ab0b-b7ec-4e28-9e52-6ae43a78e03a',
      fieldMetadataUniversalIdentifier: '3d4cb334-70eb-4fb4-bfea-295151efd389',
      position: 0,
      isVisible: true,
      size: 260,
    },
    {
      universalIdentifier: '03ed5a2c-8c05-411b-aeed-3c45232cbf8f',
      fieldMetadataUniversalIdentifier: '56b392c3-53da-4288-a102-d28b6a323e03',
      position: 1,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: '4b9b4924-f85e-4b01-a7a3-4a4147933c4e',
      fieldMetadataUniversalIdentifier: 'b2b2c2c0-15e8-4e3e-9660-78da60587853',
      position: 2,
      isVisible: true,
      size: 140,
    },
    {
      universalIdentifier: 'abc72f36-3941-4268-900d-979b20893908',
      fieldMetadataUniversalIdentifier: '2705016f-aad5-43a3-9d04-1c108c4ee264',
      position: 3,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: '05242360-bbfe-48c0-8733-0509a2ade2bb',
      fieldMetadataUniversalIdentifier: 'a4f98088-3dfa-4e8f-909a-d4c65de59c4e',
      position: 4,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: 'beabfb99-ebe4-4140-82f8-e82a5962e313',
      fieldMetadataUniversalIdentifier: '2ee26620-d854-4a07-a5b0-3ee987e14a61',
      position: 5,
      isVisible: true,
      size: 100,
    },
    {
      universalIdentifier: '2839b79e-9688-40f4-968d-d69d16e3e412',
      fieldMetadataUniversalIdentifier: '1a1da19f-0552-4b15-aa0a-5b4fe04059ae',
      position: 6,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: '66fca7a2-f64a-4cbb-a769-22638e734fea',
      fieldMetadataUniversalIdentifier: '36806b62-3caf-4109-a5cb-52fdf3c48cc3',
      position: 7,
      isVisible: true,
      size: 120,
    },
  ],
});
