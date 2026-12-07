import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: '79974969-2308-44d5-b5ab-7a10665813d7',
  name: 'Contracts',
  icon: 'IconFileText',
  color: 'blue',
  position: 2,
  type: NavigationMenuItemType.OBJECT,
  targetObjectUniversalIdentifier: CLM_OBJECT.contract,
  parentUniversalIdentifier: 'e9642bf7-1bc2-4735-8d02-54ce09290cd1',
});
