import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: '859e0146-4b7c-4b6a-9cea-397f41d2fdba',
  name: 'Approvals',
  icon: 'IconCircleCheck',
  color: 'green',
  position: 3,
  type: NavigationMenuItemType.OBJECT,
  targetObjectUniversalIdentifier: CLM_OBJECT.approval,
  parentUniversalIdentifier: 'e9642bf7-1bc2-4735-8d02-54ce09290cd1',
});
