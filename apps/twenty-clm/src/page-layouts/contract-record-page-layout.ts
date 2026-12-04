import { definePageLayout, PageLayoutTabLayoutMode, PageLayoutType } from 'twenty-sdk/define';

export default definePageLayout({
  universalIdentifier: 'b9789964-2567-4921-8ebd-b354465b2132',
  name: 'Default Contract Layout',
  type: PageLayoutType.RECORD_PAGE,
  objectUniversalIdentifier: 'dc0e565f-b6f0-44ba-a66c-4640d1fe4e2b',
  tabs: [
    {
      universalIdentifier: '23bff8a0-861c-42fa-96ee-28ded020f25c',
      title: 'Home',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '91d237f4-f59f-4685-a40a-2ac56030d5d2',
          title: 'Fields',
          type: 'FIELDS',
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: '81adabf1-e090-4465-8c58-e27faf172a86',
          },
        },
      ],
    },
    {
      universalIdentifier: '631181f4-a547-40e5-8219-12f81e0dd281',
      title: 'Timeline',
      position: 20,
      icon: 'IconTimelineEvent',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'ca4e8cb5-c94f-46aa-bd0f-496449a44006',
          title: 'Timeline',
          type: 'TIMELINE',
          configuration: {
            configurationType: 'TIMELINE',
          },
        },
      ],
    },
  ],
});
