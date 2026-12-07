import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: 'd90b254e-fd60-4ae1-8481-1a579013ee72',
  name: 'Matters',
  icon: 'IconFolder',
  color: 'red',
  position: 2,
  type: NavigationMenuItemType.OBJECT,
  targetObjectUniversalIdentifier: CLM_OBJECT.matter,
  parentUniversalIdentifier: '3de5fb96-4164-436e-a335-1c24efa3c6b6',
});
