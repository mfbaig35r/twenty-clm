import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

export default definePageLayout({
  universalIdentifier: 'd15e4869-bc6e-4de9-aa72-0218b88377fa',
  name: 'Default Clause Layout',
  type: PageLayoutType.RECORD_PAGE,
  objectUniversalIdentifier: '76e4d1b3-5e67-477b-869f-fb8d14270354',
  tabs: [
    {
      universalIdentifier: '5d7932fe-fe45-4518-8d4d-80afaf399a5b',
      title: 'Home',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '4da376b7-c65c-441c-918d-ededd76700f9',
          title: 'Fields',
          type: 'FIELDS',
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: '8205248a-e0a8-45c5-ba45-6b7b2f703985',
          },
        },
      ],
    },
    {
      universalIdentifier: 'dacc0b8b-1a3b-4deb-be81-8277f519fa0b',
      title: 'Timeline',
      position: 20,
      icon: 'IconTimelineEvent',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '4ad8a513-6b3c-494e-99e6-6529af81fccc',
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
