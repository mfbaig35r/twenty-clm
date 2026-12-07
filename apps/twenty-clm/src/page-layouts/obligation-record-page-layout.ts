import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

export default definePageLayout({
  universalIdentifier: 'f58b48a7-b860-49da-9fd0-d281d0080dc9',
  name: 'Default Obligation Layout',
  type: PageLayoutType.RECORD_PAGE,
  objectUniversalIdentifier: 'e3f3babf-599c-4da0-be0a-ccf06aecca24',
  tabs: [
    {
      universalIdentifier: 'd5bd1ad7-2f04-4ed5-98db-1fb83d860b3f',
      title: 'Home',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'db6040aa-b0ac-4c1c-898f-135d8301dc76',
          title: 'Fields',
          type: 'FIELDS',
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: '16fb6f8c-df37-46e1-9e7b-c12386db1eab',
          },
        },
      ],
    },
    {
      universalIdentifier: '592d5bf6-02dc-4941-80d4-ba8151f18487',
      title: 'Timeline',
      position: 20,
      icon: 'IconTimelineEvent',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'c8c4d68c-0cc7-49c3-9ae5-c1cf2698f7b5',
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
