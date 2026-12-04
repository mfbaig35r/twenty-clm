import { defineNavigationMenuItem, NavigationMenuItemType } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: 'a49c36e4-b51c-4381-ae8f-887199157fab',
  name: 'routing-rule',
  icon: 'IconRoute',
  color: 'gray',
  position: 9,
  type: NavigationMenuItemType.OBJECT,
  targetObjectUniversalIdentifier: CLM_OBJECT.routingRule,
});
