import { defineNavigationMenuItem, NavigationMenuItemType } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: 'eb157999-127a-486c-9a10-5354483316e0',
  name: 'clause',
  icon: 'IconArticle',
  color: 'iris',
  position: 7,
  type: NavigationMenuItemType.OBJECT,
  targetObjectUniversalIdentifier: CLM_OBJECT.clause,
});
