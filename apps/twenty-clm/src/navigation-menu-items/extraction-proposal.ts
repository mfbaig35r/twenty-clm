import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: 'ad7cfc53-6e0a-4328-b85c-43b20ef941ce',
  name: 'Extraction proposals',
  icon: 'IconSparkles',
  color: 'gray',
  position: 5,
  type: NavigationMenuItemType.OBJECT,
  targetObjectUniversalIdentifier: CLM_OBJECT.extractionProposal,
  parentUniversalIdentifier: '3de5fb96-4164-436e-a335-1c24efa3c6b6',
});
