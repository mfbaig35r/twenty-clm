import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutWidgetVerticalListHeightBehavior,
} from 'twenty-sdk/define';

const CONTRACT_REQUEST_FORM_UNIVERSAL_IDENTIFIER =
  '81b397da-a4c7-463d-81ac-1e6355aff63d';

export default definePageLayout({
  universalIdentifier: '9770f15f-e9fb-4722-a726-c9b745afac3b',
  name: 'Request a contract',
  type: 'STANDALONE_PAGE',
  tabs: [
    {
      universalIdentifier: '79fa8817-eb6c-4fdb-973d-eacd20033de8',
      title: 'Request',
      position: 0,
      icon: 'IconFilePlus',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'eb90e922-6e52-4693-a642-186a492787d7',
          title: ' ',
          type: 'FRONT_COMPONENT',
          heightBehavior:
            PageLayoutWidgetVerticalListHeightBehavior.TAB_VIEWPORT,
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier:
              CONTRACT_REQUEST_FORM_UNIVERSAL_IDENTIFIER,
          },
        },
      ],
    },
  ],
});
