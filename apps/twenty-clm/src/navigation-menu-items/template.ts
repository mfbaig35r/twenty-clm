import { defineNavigationMenuItem, NavigationMenuItemType } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: '84a9f1a1-e6a3-4d88-bac7-ad0c77e4b9b2',
  name: 'template',
  icon: 'IconTemplate',
  color: 'sky',
  position: 6,
  type: NavigationMenuItemType.OBJECT,
  targetObjectUniversalIdentifier: CLM_OBJECT.template,
});
