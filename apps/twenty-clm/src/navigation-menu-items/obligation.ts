import { defineNavigationMenuItem, NavigationMenuItemType } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: 'd21efcd2-5b17-456e-be15-c4db3c20dba5',
  name: 'obligation',
  icon: 'IconChecklist',
  color: 'orange',
  position: 3,
  type: NavigationMenuItemType.OBJECT,
  targetObjectUniversalIdentifier: CLM_OBJECT.obligation,
});
