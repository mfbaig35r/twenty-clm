import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
  PageLayoutWidgetVerticalListHeightBehavior,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import {
  MIGRATION_COPIES_PANEL_UNIVERSAL_IDENTIFIER,
  MIGRATION_FILES_PANEL_UNIVERSAL_IDENTIFIER,
  MIGRATION_VALUES_PANEL_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

export default definePageLayout({
  universalIdentifier: '03b07a7c-c8bb-4f07-bd60-4ad9fbad6706',
  name: 'Migration run',
  type: PageLayoutType.RECORD_PAGE,
  objectUniversalIdentifier: CLM_OBJECT.migrationRun,
  tabs: [
    {
      universalIdentifier: 'd207c609-7ab1-4437-b419-96843669634a',
      title: 'Home',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'f1c92c98-26dd-4c1e-a63c-f77daa9dfaa2',
          title: 'Fields',
          type: 'FIELDS',
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: '9d43a5c9-3489-408e-817c-9dbcebea7008',
          },
        },
      ],
    },
    {
      universalIdentifier: 'b69d07b6-de7e-4137-8557-543f05db6fd2',
      title: 'Files',
      position: 20,
      icon: 'IconFiles',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '18c8462c-b387-40b1-8fcd-e2e99629357e',
          title: 'Files',
          type: 'FRONT_COMPONENT',
          heightBehavior:
            PageLayoutWidgetVerticalListHeightBehavior.TAB_VIEWPORT,
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier:
              MIGRATION_FILES_PANEL_UNIVERSAL_IDENTIFIER,
          },
        },
      ],
    },
    {
      universalIdentifier: '905bd19e-b81a-4fd1-92bd-a11767d04dd1',
      title: 'Copies',
      position: 30,
      icon: 'IconCopy',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '6632bd03-5c80-4c52-9ad8-82c46311ecd5',
          title: 'Copies',
          type: 'FRONT_COMPONENT',
          heightBehavior:
            PageLayoutWidgetVerticalListHeightBehavior.TAB_VIEWPORT,
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier:
              MIGRATION_COPIES_PANEL_UNIVERSAL_IDENTIFIER,
          },
        },
      ],
    },
    {
      universalIdentifier: 'a1bda792-ca19-47b5-8178-7a54e8179b2f',
      title: 'Values',
      position: 40,
      icon: 'IconChecklist',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '8b4d1671-8779-42ac-92fc-97a8ffeb5aeb',
          title: 'Values',
          type: 'FRONT_COMPONENT',
          heightBehavior:
            PageLayoutWidgetVerticalListHeightBehavior.TAB_VIEWPORT,
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier:
              MIGRATION_VALUES_PANEL_UNIVERSAL_IDENTIFIER,
          },
        },
      ],
    },
  ],
});
