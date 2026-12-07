import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import {
  CLM_METRICS_PAGE_LAYOUT_UNIVERSAL_IDENTIFIER,
  CONTRACTS_FOLDER_NAVIGATION_MENU_ITEM_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: '1558ae72-f31a-47dd-aeba-50457bd299c0',
  name: 'Metrics',
  icon: 'IconChartBar',
  color: 'gray',
  position: 7,
  type: NavigationMenuItemType.PAGE_LAYOUT,
  pageLayoutUniversalIdentifier: CLM_METRICS_PAGE_LAYOUT_UNIVERSAL_IDENTIFIER,
  parentUniversalIdentifier:
    CONTRACTS_FOLDER_NAVIGATION_MENU_ITEM_UNIVERSAL_IDENTIFIER,
});
