import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
  PageLayoutWidgetVerticalListHeightBehavior,
} from 'twenty-sdk/define';

const TEMPLATE_FILE_PANEL_UNIVERSAL_IDENTIFIER =
  '93f55ad8-ff09-46fd-9f82-eb6e50fda149';

export default definePageLayout({
  universalIdentifier: '8879f447-58ce-4521-9c0d-fdbb745b4808',
  name: 'Default Template Layout',
  type: PageLayoutType.RECORD_PAGE,
  objectUniversalIdentifier: '4949c941-b077-4ac6-afc0-dae10024ad2b',
  tabs: [
    {
      universalIdentifier: '0ac43d6c-63ba-4873-aa71-8eb285162622',
      title: 'Home',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'e8bf54e2-d1e8-4d37-8cd9-5d487a1ffc99',
          title: 'Fields',
          type: 'FIELDS',
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: 'fbf2aa88-2583-4b62-a5b9-91bd1b741688',
          },
        },
      ],
    },
    {
      universalIdentifier: '62f25958-3a8f-4abc-a73d-816a04afd268',
      title: 'File',
      position: 15,
      icon: 'IconFileText',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '556d5e4d-3279-441a-ae4b-b362b56fa125',
          title: 'Template file',
          type: 'FRONT_COMPONENT',
          heightBehavior:
            PageLayoutWidgetVerticalListHeightBehavior.TAB_VIEWPORT,
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier:
              TEMPLATE_FILE_PANEL_UNIVERSAL_IDENTIFIER,
          },
        },
      ],
    },
    {
      universalIdentifier: 'a046b9f2-1fb2-490b-a418-ec0ab26501d7',
      title: 'Timeline',
      position: 20,
      icon: 'IconTimelineEvent',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '8ce71ee8-d9b9-46ed-bd0f-4c9f6ff7ff34',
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
