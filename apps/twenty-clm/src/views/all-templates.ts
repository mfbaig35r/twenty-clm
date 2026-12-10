import { defineView } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineView({
  universalIdentifier: 'f610ebd4-69f5-4616-84cf-9eb0be882a25',
  name: 'Templates',
  objectUniversalIdentifier: CLM_OBJECT.template,
  type: 'TABLE',
  icon: 'IconTable',
  position: 0,
  fields: [
    {
      universalIdentifier: '19583de9-518a-4382-b9f0-cd00dcfa8f21',
      fieldMetadataUniversalIdentifier: '282c45a1-4087-4105-adcc-dff7c3287c1c',
      position: 0,
      isVisible: true,
      size: 240,
    },
    {
      universalIdentifier: '5eac483b-ccd3-46ea-8b06-1819e7639d74',
      fieldMetadataUniversalIdentifier: 'd180baa1-8757-4143-a28c-b8f3543cd5dc',
      position: 1,
      isVisible: true,
      size: 150,
    },
    {
      universalIdentifier: 'fd2dfb72-b833-4c8b-ab20-d7fdd5182a07',
      fieldMetadataUniversalIdentifier: 'ec103915-e602-4020-bed8-83c22ec54e6a',
      position: 2,
      isVisible: true,
      size: 90,
    },
    {
      universalIdentifier: '9c6517c2-896e-47d6-843a-c1eced2ec477',
      fieldMetadataUniversalIdentifier: 'ba6c0203-582c-46f5-9baa-a009d7212582',
      position: 3,
      isVisible: true,
      size: 300,
    },
  ],
});
