import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutWidgetVerticalListHeightBehavior,
} from 'twenty-sdk/define';

import {
  COUNTERPARTIES_PAGE_LAYOUT_UNIVERSAL_IDENTIFIER,
  COUNTERPARTY_CONSOLIDATION_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

export default definePageLayout({
  universalIdentifier: COUNTERPARTIES_PAGE_LAYOUT_UNIVERSAL_IDENTIFIER,
  name: 'Counterparties',
  type: 'STANDALONE_PAGE',
  tabs: [
    {
      universalIdentifier: '43a969f8-5372-4810-b8ad-40bec3d67eba',
      title: 'Counterparties',
      position: 0,
      icon: 'IconArrowMerge',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'b6768fb2-c92f-476b-8a41-e9cb30992ea9',
          title: ' ',
          type: 'FRONT_COMPONENT',
          heightBehavior:
            PageLayoutWidgetVerticalListHeightBehavior.TAB_VIEWPORT,
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier:
              COUNTERPARTY_CONSOLIDATION_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
          },
        },
      ],
    },
  ],
});
