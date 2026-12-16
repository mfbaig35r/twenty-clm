import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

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
  ],
});
