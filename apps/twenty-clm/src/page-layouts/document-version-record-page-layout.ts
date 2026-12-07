import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

export default definePageLayout({
  universalIdentifier: '012b4db9-0a8d-4a0e-b2cf-5bcb7dba772f',
  name: 'Default Document version Layout',
  type: PageLayoutType.RECORD_PAGE,
  objectUniversalIdentifier: 'c3c8c225-7bd3-4e5d-b0f4-d7170255584a',
  tabs: [
    {
      universalIdentifier: '387c7812-fecf-44e0-8e27-c5afc951ba56',
      title: 'Home',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '9fea4ad2-cf20-49b7-b8be-c3a0799b3aae',
          title: 'Fields',
          type: 'FIELDS',
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: '89e41d73-35d9-4ed0-b00e-a5e14c5f7980',
          },
        },
      ],
    },
    {
      universalIdentifier: '3ce526dc-228e-4408-83b5-6a95b48a7517',
      title: 'Timeline',
      position: 20,
      icon: 'IconTimelineEvent',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '55816342-0d8b-4b63-bb07-9ca951d9125b',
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
