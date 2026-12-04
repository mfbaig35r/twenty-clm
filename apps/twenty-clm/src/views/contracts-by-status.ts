import { defineView } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineView({
  universalIdentifier: 'b870f707-8450-42a5-a64c-ac7f820d1950',
  name: 'By status',
  objectUniversalIdentifier: CLM_OBJECT.contract,
  type: 'KANBAN',
  icon: 'IconLayoutKanban',
  position: 1,
  mainGroupByFieldMetadataUniversalIdentifier: 'c9f0ef7f-8cbd-4a60-b8ea-ac0491a5a380',
  shouldHideEmptyGroups: false,
  fields: [
    {
      universalIdentifier: '44d1e929-c335-4099-ba4d-d8eb8d94e368',
      fieldMetadataUniversalIdentifier: 'd125d7e8-729f-4733-a96b-46ad9a840bf9',
      position: 0,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: '301db421-44e4-42e2-aaf3-4b1c79852d50',
      fieldMetadataUniversalIdentifier: 'b2b8ffd0-e5ef-4af1-8418-03ead9e3a944',
      position: 1,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: '38946ef8-20f6-4007-bfe0-3f7f8d323c36',
      fieldMetadataUniversalIdentifier: '617ed0a5-9862-473c-8f9c-70eb04092ac1',
      position: 2,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: '463826c1-606b-466e-827a-710b6f8cba64',
      fieldMetadataUniversalIdentifier: '0040feea-4300-403e-b35f-7c16002df5dd',
      position: 3,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: '413a9af1-254b-46b7-a5b7-5ed0fc303212',
      fieldMetadataUniversalIdentifier: 'da2612ff-724c-4a55-b590-18ecb005aa35',
      position: 4,
      isVisible: true,
      size: 200,
    },
  ],
});
