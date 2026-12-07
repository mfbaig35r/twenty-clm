import { defineView } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineView({
  universalIdentifier: 'b870f707-8450-42a5-a64c-ac7f820d1950',
  name: 'By status',
  objectUniversalIdentifier: CLM_OBJECT.contract,
  type: 'KANBAN',
  icon: 'IconLayoutKanban',
  position: 1,
  mainGroupByFieldMetadataUniversalIdentifier:
    'c9f0ef7f-8cbd-4a60-b8ea-ac0491a5a380',
  shouldHideEmptyGroups: false,
  kanbanColumnWidth: 240,
  groups: [
    {
      universalIdentifier: '5a23aae2-24ed-4d28-af42-caa639841962',
      fieldValue: 'REQUESTED',
      isVisible: true,
      position: 0,
    },
    {
      universalIdentifier: 'e6876f26-30e7-479b-ac47-8dced2e8b459',
      fieldValue: 'DRAFT',
      isVisible: true,
      position: 1,
    },
    {
      universalIdentifier: 'f74dc535-b796-424b-8f37-5c3d339b8533',
      fieldValue: 'IN_NEGOTIATION',
      isVisible: true,
      position: 2,
    },
    {
      universalIdentifier: 'c3f7eef9-41ee-42f7-87c2-74eaa023013a',
      fieldValue: 'PENDING_APPROVAL',
      isVisible: true,
      position: 3,
    },
    {
      universalIdentifier: '63b7ec99-bada-41c5-941e-cbd0d28fd4b2',
      fieldValue: 'APPROVED',
      isVisible: true,
      position: 4,
    },
    {
      universalIdentifier: '203d8919-113a-4c7f-b3ac-2592a0605711',
      fieldValue: 'OUT_FOR_SIGNATURE',
      isVisible: true,
      position: 5,
    },
    {
      universalIdentifier: '6aa48ffb-1e6e-452b-95af-c2532a4b1065',
      fieldValue: 'SIGNED',
      isVisible: true,
      position: 6,
    },
    {
      universalIdentifier: '123e30f0-ab2d-4a4b-82df-2f1cd9967cc4',
      fieldValue: 'ACTIVE',
      isVisible: true,
      position: 7,
    },
    {
      universalIdentifier: '852213fd-0fe5-4e73-abfb-a9b94a1eb0a9',
      fieldValue: 'EXPIRING',
      isVisible: true,
      position: 8,
    },
    {
      universalIdentifier: 'a46173e3-1582-4e1e-a5cb-f54d8edf72ef',
      fieldValue: 'RENEWED',
      isVisible: true,
      position: 9,
    },
    {
      universalIdentifier: 'f4ef8a86-9a6a-4b86-b987-6e41110111d8',
      fieldValue: 'TERMINATED',
      isVisible: false,
      position: 10,
    },
    {
      universalIdentifier: '8da43140-5494-4ba8-be11-9e031443592c',
      fieldValue: 'EXPIRED',
      isVisible: false,
      position: 11,
    },
  ],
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
