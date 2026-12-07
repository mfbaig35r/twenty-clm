import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

export default definePageLayout({
  universalIdentifier: '2ca902ff-4fae-4f13-8883-2e3facbf51c4',
  name: 'Default Matter Layout',
  type: PageLayoutType.RECORD_PAGE,
  objectUniversalIdentifier: '0a6fb6cb-6fc7-4284-adcf-1e6c18a018a6',
  tabs: [
    {
      universalIdentifier: '9749ff55-fbd9-4d3d-84c7-597627de2510',
      title: 'Home',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'ef0ad423-bc39-4a92-a658-eceabf6c9fa4',
          title: 'Fields',
          type: 'FIELDS',
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: '442f27a9-a1d7-414e-b4f7-c9719ea09a7c',
          },
        },
      ],
    },
    {
      universalIdentifier: 'b4f33384-09d3-4b82-b3ef-fd0eddba6b46',
      title: 'Timeline',
      position: 20,
      icon: 'IconTimelineEvent',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'a1b95c15-b904-4ba6-b771-df5d39dbe03a',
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
