import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default definePageLayout({
  universalIdentifier: '2b1656c8-ef53-4d3d-ace4-6a6b1f2d1ca5',
  name: 'Migration item',
  type: PageLayoutType.RECORD_PAGE,
  objectUniversalIdentifier: CLM_OBJECT.migrationItem,
  tabs: [
    {
      universalIdentifier: 'e0edc184-1318-4583-b2c0-c5b7bd7ee7f2',
      title: 'Home',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '04df5db6-c1c8-4578-98c0-d8c1f60b0a51',
          title: 'Fields',
          type: 'FIELDS',
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: '8f7c0196-d34a-49d4-8ac0-961b6ec1658e',
          },
        },
      ],
    },
  ],
});
