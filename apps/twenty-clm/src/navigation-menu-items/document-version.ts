import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: '724acc7e-d91f-4762-acfb-de678a0073df',
  name: 'Document versions',
  icon: 'IconVersions',
  color: 'gray',
  position: 4,
  type: NavigationMenuItemType.OBJECT,
  targetObjectUniversalIdentifier: CLM_OBJECT.documentVersion,
  parentUniversalIdentifier: '3de5fb96-4164-436e-a335-1c24efa3c6b6',
});
