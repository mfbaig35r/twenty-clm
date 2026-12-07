import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: 'd21efcd2-5b17-456e-be15-c4db3c20dba5',
  name: 'Obligations',
  icon: 'IconChecklist',
  color: 'orange',
  position: 4,
  type: NavigationMenuItemType.OBJECT,
  targetObjectUniversalIdentifier: CLM_OBJECT.obligation,
  parentUniversalIdentifier: 'e9642bf7-1bc2-4735-8d02-54ce09290cd1',
});
