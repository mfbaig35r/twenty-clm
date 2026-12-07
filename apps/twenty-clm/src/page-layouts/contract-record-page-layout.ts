import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
  PageLayoutWidgetVerticalListHeightBehavior,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

const CONTRACT_VERSIONS_PANEL_UNIVERSAL_IDENTIFIER =
  'aeb96421-79a9-4732-9cb6-26ae63bbcf64';
const CONTRACT_EDITOR_UNIVERSAL_IDENTIFIER =
  'b8c2aa76-3076-4dd6-b4d3-f169d510b427';
const CONTRACT_OBLIGATIONS_PANEL_UNIVERSAL_IDENTIFIER =
  'a55d76f0-ab91-485e-958f-66978df8f46e';
const CONTRACT_APPROVALS_PANEL_UNIVERSAL_IDENTIFIER =
  '96aa3342-34be-4e6f-a962-f687f1133c11';
const CONTRACT_HISTORY_PANEL_UNIVERSAL_IDENTIFIER =
  '906784f1-ce1a-4a40-93c7-ecbe241126a7';
const CONTRACT_CLAUSES_PANEL_UNIVERSAL_IDENTIFIER =
  'c5de5d8c-a7a9-4f5c-bb6e-5a950ea0dde3';
const CONTRACT_EXTRACTIONS_PANEL_UNIVERSAL_IDENTIFIER =
  '52947d7a-11ad-4323-bd10-ffb8732e6b00';

export default definePageLayout({
  universalIdentifier: 'b9789964-2567-4921-8ebd-b354465b2132',
  name: 'Default Contract Layout',
  type: PageLayoutType.RECORD_PAGE,
  objectUniversalIdentifier: CLM_OBJECT.contract,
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
      universalIdentifier: 'cd284fd2-168c-4d71-ae99-c9f83aa22ade',
      title: 'Versions',
      position: 15,
      icon: 'IconVersions',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '75dc7c7b-178b-4b20-a944-805f8f1dff07',
          title: 'Versions',
          type: 'FRONT_COMPONENT',
          heightBehavior:
            PageLayoutWidgetVerticalListHeightBehavior.TAB_VIEWPORT,
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier:
              CONTRACT_VERSIONS_PANEL_UNIVERSAL_IDENTIFIER,
          },
        },
      ],
    },
    {
      universalIdentifier: '3ddd8e34-fefa-4ad9-b57e-d89c12942dd2',
      title: 'Editor',
      position: 16,
      icon: 'IconEdit',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '4bcac828-e16c-48b2-a362-eb397ba23d47',
          title: 'Editor',
          type: 'FRONT_COMPONENT',
          heightBehavior:
            PageLayoutWidgetVerticalListHeightBehavior.TAB_VIEWPORT,
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier:
              CONTRACT_EDITOR_UNIVERSAL_IDENTIFIER,
          },
        },
      ],
    },
    {
      universalIdentifier: '60b18df1-8c27-4e6a-bfb9-65871b22cc8d',
      title: 'Approvals',
      position: 17,
      icon: 'IconCircleCheck',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'c431cf74-1381-4460-b0c2-495494e8c0ab',
          title: 'Approvals',
          type: 'FRONT_COMPONENT',
          heightBehavior:
            PageLayoutWidgetVerticalListHeightBehavior.TAB_VIEWPORT,
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier:
              CONTRACT_APPROVALS_PANEL_UNIVERSAL_IDENTIFIER,
          },
        },
      ],
    },
    {
      universalIdentifier: '39b12cb8-5f0b-44f2-bbf7-49b5411fb21d',
      title: 'Obligations',
      position: 18,
      icon: 'IconChecklist',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '2c5b3a74-754e-4cbe-a2b6-12d1d2997178',
          title: 'Obligations',
          type: 'FRONT_COMPONENT',
          heightBehavior:
            PageLayoutWidgetVerticalListHeightBehavior.TAB_VIEWPORT,
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier:
              CONTRACT_OBLIGATIONS_PANEL_UNIVERSAL_IDENTIFIER,
          },
        },
      ],
    },
    {
      universalIdentifier: 'c8335b30-043f-499c-a399-d3a407c60c82',
      title: 'History',
      position: 19,
      icon: 'IconHistory',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '3d4db906-50e9-46e2-a9d4-a4b4ac7c11c2',
          title: 'History',
          type: 'FRONT_COMPONENT',
          heightBehavior:
            PageLayoutWidgetVerticalListHeightBehavior.TAB_VIEWPORT,
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier:
              CONTRACT_HISTORY_PANEL_UNIVERSAL_IDENTIFIER,
          },
        },
      ],
    },
    {
      universalIdentifier: '03eb468b-f3f9-4215-a50d-37036d07a3b4',
      title: 'Clauses',
      position: 18.2,
      icon: 'IconListNumbers',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'c8fc9c15-3057-4035-bbc0-4f46f31b5f9a',
          title: 'Clauses',
          type: 'FRONT_COMPONENT',
          heightBehavior:
            PageLayoutWidgetVerticalListHeightBehavior.TAB_VIEWPORT,
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier:
              CONTRACT_CLAUSES_PANEL_UNIVERSAL_IDENTIFIER,
          },
        },
      ],
    },
    {
      universalIdentifier: '7cf98c1e-c4a0-4505-ac97-2813c3444d8e',
      title: 'Review',
      position: 18.5,
      icon: 'IconSparkles',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'bc6f7cd6-f057-4f6b-8c71-d2912fa9c708',
          title: 'Extraction review',
          type: 'FRONT_COMPONENT',
          heightBehavior:
            PageLayoutWidgetVerticalListHeightBehavior.TAB_VIEWPORT,
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier:
              CONTRACT_EXTRACTIONS_PANEL_UNIVERSAL_IDENTIFIER,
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
