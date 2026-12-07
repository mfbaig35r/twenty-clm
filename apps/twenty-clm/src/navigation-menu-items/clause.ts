import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: 'eb157999-127a-486c-9a10-5354483316e0',
  name: 'Clauses',
  icon: 'IconArticle',
  color: 'iris',
  position: 1,
  type: NavigationMenuItemType.OBJECT,
  targetObjectUniversalIdentifier: CLM_OBJECT.clause,
  parentUniversalIdentifier: '3de5fb96-4164-436e-a335-1c24efa3c6b6',
});
