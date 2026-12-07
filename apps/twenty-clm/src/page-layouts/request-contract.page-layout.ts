import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutWidgetVerticalListHeightBehavior,
} from 'twenty-sdk/define';

import {
  CONTRACT_REQUEST_FORM_UNIVERSAL_IDENTIFIER,
  REQUEST_CONTRACT_PAGE_LAYOUT_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

export default definePageLayout({
  universalIdentifier: REQUEST_CONTRACT_PAGE_LAYOUT_UNIVERSAL_IDENTIFIER,
  name: 'Request a contract',
  type: 'STANDALONE_PAGE',
  tabs: [
    {
      universalIdentifier: '79fa8817-eb6c-4fdb-973d-eacd20033de8',
      title: 'Request',
      position: 0,
      icon: 'IconFilePlus',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'eb90e922-6e52-4693-a642-186a492787d7',
          title: ' ',
          type: 'FRONT_COMPONENT',
          heightBehavior:
            PageLayoutWidgetVerticalListHeightBehavior.TAB_VIEWPORT,
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier:
              CONTRACT_REQUEST_FORM_UNIVERSAL_IDENTIFIER,
          },
        },
      ],
    },
  ],
});
