import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

export default definePageLayout({
  universalIdentifier: 'e507d5bb-b003-493a-8f3c-62e91d0fd874',
  name: 'Default Approval Layout',
  type: PageLayoutType.RECORD_PAGE,
  objectUniversalIdentifier: '8fa0b7f7-7d67-4099-be95-2056da4f9b35',
  tabs: [
    {
      universalIdentifier: '96dd1065-e772-4673-b468-e34176af36c1',
      title: 'Home',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '20f1a547-cafe-4ef6-bbc3-1f2ffb7246ce',
          title: 'Fields',
          type: 'FIELDS',
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: 'ac735521-c703-4acb-a7b7-c229c8a249ca',
          },
        },
      ],
    },
    {
      universalIdentifier: '48f2b304-bff8-4f14-be3b-b1967f2abff4',
      title: 'Timeline',
      position: 20,
      icon: 'IconTimelineEvent',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'abd238ce-c441-4232-8d70-aa452a77e385',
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
