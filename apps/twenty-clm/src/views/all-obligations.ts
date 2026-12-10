import { defineView } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineView({
  universalIdentifier: '2a23dcb9-79ea-48af-a8e9-af5951bf59e1',
  name: 'All obligations',
  objectUniversalIdentifier: CLM_OBJECT.obligation,
  type: 'TABLE',
  icon: 'IconTable',
  position: 0,
  fields: [
    {
      universalIdentifier: '0e833235-662e-4883-8af9-dc04bca2686f',
      fieldMetadataUniversalIdentifier: 'ae651d2a-f792-4a3b-ae0a-6e61cb1004ea',
      position: 0,
      isVisible: true,
      size: 260,
    },
    {
      universalIdentifier: 'c1cdc71a-6af5-4089-afa9-446065fba1fc',
      fieldMetadataUniversalIdentifier: '2c1e9312-4d4a-4977-9d14-ce62880053e8',
      position: 1,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: '7ce943dc-3864-47b0-a046-af4d4756ffdf',
      fieldMetadataUniversalIdentifier: 'c96b59fb-d927-4ca4-b0c1-af81703db614',
      position: 2,
      isVisible: true,
      size: 150,
    },
    {
      universalIdentifier: '92ea0954-50ad-4fa4-9949-0cd395042b40',
      fieldMetadataUniversalIdentifier: '8370a555-20e9-455d-a33e-d9405b449c96',
      position: 3,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: '4fb9f75e-61c2-4943-b594-2b4ba94ce9e0',
      fieldMetadataUniversalIdentifier: '937b4de7-ccb1-419c-8ff0-92da21d9a041',
      position: 4,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: 'a61fb657-3ef7-4988-ba8c-aad8fad9e88d',
      fieldMetadataUniversalIdentifier: '2d5d17f5-3104-459d-88d8-5abcfefd5318',
      position: 5,
      isVisible: true,
      size: 150,
    },
    {
      universalIdentifier: 'afc94909-f2a9-458a-b1a1-6c6f3702a3b4',
      fieldMetadataUniversalIdentifier: '147b337d-45ff-48cf-a382-ccb9d2fba5f3',
      position: 6,
      isVisible: true,
      size: 120,
    },
  ],
});
