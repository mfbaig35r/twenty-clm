import { definePageLayout, PageLayoutTabLayoutMode, PageLayoutWidgetVerticalListHeightBehavior } from 'twenty-sdk/define';

export default definePageLayout({
  universalIdentifier: 'a1b2c3d4-0023-4e5f-8a9b-0c1d2e3f4a5b',
  name: 'Counterparties',
  type: 'STANDALONE_PAGE',
  tabs: [
    {
      universalIdentifier: 'a1b2c3d4-0024-4e5f-8a9b-0c1d2e3f4a5b',
      title: 'Counterparties',
      position: 0,
      icon: 'IconArrowMerge',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'a1b2c3d4-0025-4e5f-8a9b-0c1d2e3f4a5b',
          title: ' ',
          type: 'FRONT_COMPONENT',
          heightBehavior: PageLayoutWidgetVerticalListHeightBehavior.TAB_VIEWPORT,
          configuration: { configurationType: 'FRONT_COMPONENT', frontComponentUniversalIdentifier: 'a1b2c3d4-0022-4e5f-8a9b-0c1d2e3f4a5b' },
        },
      ],
    },
  ],
});
