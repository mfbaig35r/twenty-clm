import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

export default definePageLayout({
  universalIdentifier: 'b5dbcf51-4ebd-46ea-93e4-3407d20e2a47',
  name: 'Default Signature request Layout',
  type: PageLayoutType.RECORD_PAGE,
  objectUniversalIdentifier: '82dd19a6-ac67-4872-a678-337f57f45478',
  tabs: [
    {
      universalIdentifier: '65edbaa5-0bf3-42af-887a-4e310d4a7176',
      title: 'Home',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'a3d74f87-ba71-497f-bd94-20ec7c3d77d4',
          title: 'Fields',
          type: 'FIELDS',
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: '9ec69cb4-dcbc-4056-a411-3e86bb2d1ac1',
          },
        },
      ],
    },
    {
      universalIdentifier: '6b21e835-f36b-40ec-aedd-6c527247f1af',
      title: 'Timeline',
      position: 20,
      icon: 'IconTimelineEvent',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '8a15e734-017c-413a-b88f-b5787987a970',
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
