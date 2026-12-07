import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutWidgetVerticalListHeightBehavior,
} from 'twenty-sdk/define';

export default definePageLayout({
  universalIdentifier: '0a9f13f6-5701-456e-85b1-16a5285f745e',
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
              '43727601-515c-4e10-945a-67a71bbc25d1',
          },
        },
      ],
    },
  ],
});
