import { defineView } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineView({
  universalIdentifier: '50c26680-dd19-43d6-a230-8bdb6a6cf6a6',
  name: 'All signature requests',
  objectUniversalIdentifier: CLM_OBJECT.signatureRequest,
  type: 'TABLE',
  icon: 'IconTable',
  position: 0,
  fields: [
    {
      universalIdentifier: 'c60b81cc-6d05-4f41-aeb0-bee478a35fa8',
      fieldMetadataUniversalIdentifier: '7e7dd532-9942-4a81-b695-4de6077c417f',
      position: 0,
      isVisible: true,
      size: 220,
    },
    {
      universalIdentifier: '57250849-e569-481a-a1ad-ae6a609f7190',
      fieldMetadataUniversalIdentifier: '9efb150f-177b-4ba9-8a93-3785d13adaca',
      position: 1,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: 'fdedd527-6376-48a1-8f25-0d0d861e339c',
      fieldMetadataUniversalIdentifier: '18294c07-b5f0-4818-9d11-8ff5c3a5d3b5',
      position: 2,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: 'd4ebf05a-aa81-4887-88da-0f02aa200a5a',
      fieldMetadataUniversalIdentifier: '8788bd9f-4f9f-470a-b752-9079bb6ff8af',
      position: 3,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: 'cba351bf-5a9b-4e44-bb38-401312f69038',
      fieldMetadataUniversalIdentifier: 'fefdbff8-eb48-4119-92fe-606676abf7c6',
      position: 4,
      isVisible: true,
      size: 160,
    },
    {
      universalIdentifier: '5b4c67ef-d11c-4f5a-ad0e-db18479dd86f',
      fieldMetadataUniversalIdentifier: '9d7eb368-b3a8-442c-b382-326da8044506',
      position: 5,
      isVisible: true,
      size: 160,
    },
    {
      universalIdentifier: '0683fb94-1cf2-4b64-8632-d394a920f63e',
      fieldMetadataUniversalIdentifier: 'a955373d-4ce8-4a3a-aa88-2005f8b30c59',
      position: 6,
      isVisible: true,
      size: 200,
    },
  ],
});
