import { defineView } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineView({
  universalIdentifier: 'bec954d8-a49a-4df3-a1e6-5cd73bb26203',
  name: 'Clauses',
  objectUniversalIdentifier: CLM_OBJECT.documentClause,
  type: 'TABLE',
  icon: 'IconListNumbers',
  position: 0,
  fields: [
    {
      universalIdentifier: '3d53c2a3-e0a1-4a30-82bc-d1ab91f1b9bc',
      fieldMetadataUniversalIdentifier: '12a58b30-5a84-4536-93b9-bdc87b2b7baf',
      position: 0,
      isVisible: true,
      size: 280,
    },
    {
      universalIdentifier: 'b2fb4df0-7589-45b7-bd14-43a38a5d6c35',
      fieldMetadataUniversalIdentifier: 'b4246f9f-c344-4dbf-9d58-3f48ab8a7746',
      position: 1,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: '6da7111a-28c5-44fa-990c-44f0b8fda29d',
      fieldMetadataUniversalIdentifier: '6c4b65e2-9860-4514-884c-3c295421d0fd',
      position: 2,
      isVisible: true,
      size: 160,
    },
    {
      universalIdentifier: '9a5845aa-8540-4034-b9f7-b5fec5f14b3f',
      fieldMetadataUniversalIdentifier: 'c29be6e1-d919-436f-a5c2-b39fe0cb1c5f',
      position: 3,
      isVisible: true,
      size: 220,
    },
    {
      universalIdentifier: 'a615e2d0-c87d-4aa0-8901-1487a6b96d21',
      fieldMetadataUniversalIdentifier: 'c08daefc-3909-4b0a-9d32-36472b59dceb',
      position: 4,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: '9b1e3760-240c-4caa-8ab7-c01c8fabdeb4',
      fieldMetadataUniversalIdentifier: '3fa904a6-adf8-4c5b-b272-b706a9435486',
      position: 5,
      isVisible: true,
      size: 80,
    },
    {
      universalIdentifier: '623e0d6c-525a-4879-97a7-887b2337b126',
      fieldMetadataUniversalIdentifier: 'b75478dc-503b-48b3-9396-d1bdc1679134',
      position: 6,
      isVisible: true,
      size: 70,
    },
  ],
});
