import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

export default definePageLayout({
  universalIdentifier: '43370db7-a11e-471c-b117-b8882eed84c7',
  name: 'Default Routing rule Layout',
  type: PageLayoutType.RECORD_PAGE,
  objectUniversalIdentifier: '0742ac2a-3e52-430f-b6b4-4efc3a1ac4f2',
  tabs: [
    {
      universalIdentifier: 'd2bd9c6b-497e-4194-abfe-bd06d8d36d72',
      title: 'Home',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '56f64063-1212-47a4-814e-d8876b49921d',
          title: 'Fields',
          type: 'FIELDS',
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: '44038bca-e9a4-4d76-9209-41a41c78527d',
          },
        },
      ],
    },
    {
      universalIdentifier: 'fd5a6915-d3e3-4c79-997c-4818095beaee',
      title: 'Timeline',
      position: 20,
      icon: 'IconTimelineEvent',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '9b70436b-690c-4cb6-90f5-ede9c00d5072',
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
