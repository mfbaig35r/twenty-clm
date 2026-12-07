import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: 'a49c36e4-b51c-4381-ae8f-887199157fab',
  name: 'Routing rules',
  icon: 'IconRoute',
  color: 'gray',
  position: 3,
  type: NavigationMenuItemType.OBJECT,
  targetObjectUniversalIdentifier: CLM_OBJECT.routingRule,
  parentUniversalIdentifier: '3de5fb96-4164-436e-a335-1c24efa3c6b6',
});
