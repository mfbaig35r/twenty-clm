import { defineView } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineView({
  universalIdentifier: 'a929cb13-2954-4ef8-8c6c-71759fcca723',
  name: 'All approvals',
  objectUniversalIdentifier: CLM_OBJECT.approval,
  type: 'TABLE',
  icon: 'IconTable',
  position: 0,
  fields: [
    {
      universalIdentifier: '05ab1ec7-125c-470a-bf22-b37b4363ef83',
      fieldMetadataUniversalIdentifier: 'bb3460f8-e6b6-4458-9520-84ca52fa9f18',
      position: 0,
      isVisible: true,
      size: 220,
    },
    {
      universalIdentifier: '2b4bab0f-5038-434e-8afa-66892d7a29eb',
      fieldMetadataUniversalIdentifier: 'e796e5ef-2eb8-4630-8d43-1da5c9038866',
      position: 1,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: '3a283f34-aa83-46e2-8b61-a1e8fdb53519',
      fieldMetadataUniversalIdentifier: '917fd00d-9e78-42db-90c9-f3ca4d739117',
      position: 2,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: '8c903729-032f-448f-a893-330c180940b1',
      fieldMetadataUniversalIdentifier: '67503cab-218a-48c5-8c2a-760f59cdce4d',
      position: 3,
      isVisible: true,
      size: 80,
    },
    {
      universalIdentifier: '0c088a15-a238-47b7-820e-b73d70d13896',
      fieldMetadataUniversalIdentifier: '1203fdd6-01bf-4681-9efd-dfd124066559',
      position: 4,
      isVisible: true,
      size: 150,
    },
    {
      universalIdentifier: '17391033-f70a-435e-927e-e5135b4faef3',
      fieldMetadataUniversalIdentifier: '7e81bc71-a782-4876-8c33-e494a53639c3',
      position: 5,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: 'e645c75a-d51e-415d-8ea3-176ad3909f87',
      fieldMetadataUniversalIdentifier: 'd42eb3d5-536d-4941-942d-fd003ca9512f',
      position: 6,
      isVisible: true,
      size: 160,
    },
  ],
});
