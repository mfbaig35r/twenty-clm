import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import {
  CONTRACTS_FOLDER_NAVIGATION_MENU_ITEM_UNIVERSAL_IDENTIFIER,
  COUNTERPARTIES_PAGE_LAYOUT_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: '3cecbb77-d15f-4388-9dde-5b6787adb8a8',
  name: 'Counterparties',
  icon: 'IconArrowMerge',
  color: 'gray',
  position: 8,
  type: NavigationMenuItemType.PAGE_LAYOUT,
  pageLayoutUniversalIdentifier:
    COUNTERPARTIES_PAGE_LAYOUT_UNIVERSAL_IDENTIFIER,
  parentUniversalIdentifier:
    CONTRACTS_FOLDER_NAVIGATION_MENU_ITEM_UNIVERSAL_IDENTIFIER,
});
