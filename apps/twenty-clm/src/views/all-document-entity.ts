import { defineView } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineView({
  universalIdentifier: 'e3719737-e3e1-4352-ad7b-47dcd1b71065',
  name: 'Facts',
  objectUniversalIdentifier: CLM_OBJECT.documentEntity,
  type: 'TABLE',
  icon: 'IconTags',
  position: 0,
  fields: [
    {
      universalIdentifier: '2cca2cac-b7a7-4f47-9e4d-9d74ef4cebb2',
      fieldMetadataUniversalIdentifier: 'a5d18a89-3763-4ba7-bdc9-3d21dbcf2a62',
      position: 0,
      isVisible: true,
      size: 260,
    },
    {
      universalIdentifier: 'bb01c4c4-5660-44e8-980e-7f5536d7d10a',
      fieldMetadataUniversalIdentifier: 'ac6d8f49-4df3-4cad-87ef-a02ee641eb22',
      position: 1,
      isVisible: true,
      size: 140,
    },
    {
      universalIdentifier: 'db88c6a3-8f3a-4ca5-be21-f64f0e805291',
      fieldMetadataUniversalIdentifier: 'd9f70a19-3bda-433c-951e-855ab94bd3f7',
      position: 2,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: '5d320554-e470-4eb0-9ce5-3bcd862f48e1',
      fieldMetadataUniversalIdentifier: 'c7dd59d2-ec26-4d2f-8d62-6d729ab6b31d',
      position: 3,
      isVisible: true,
      size: 140,
    },
    {
      universalIdentifier: '59401c2c-2a35-4931-a0d0-618e2c296dc7',
      fieldMetadataUniversalIdentifier: '3e977156-86b3-4ec5-8b36-28022444ed81',
      position: 4,
      isVisible: true,
      size: 220,
    },
    {
      universalIdentifier: '633f5500-d910-423e-a0ee-5a3c7de9096b',
      fieldMetadataUniversalIdentifier: 'aece9810-f8d9-4a01-b4b5-2b14a874d7b6',
      position: 5,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: 'c1d8bdd0-a959-4623-a9f9-7856a487085b',
      fieldMetadataUniversalIdentifier: '2c0fa77a-45dc-4f0b-bfb0-eb5c7ececd86',
      position: 6,
      isVisible: true,
      size: 100,
    },
  ],
});
