import { defineNavigationMenuItem, NavigationMenuItemType } from 'twenty-sdk/define';

export default defineNavigationMenuItem({
  universalIdentifier: 'a1b2c3d4-0026-4e5f-8a9b-0c1d2e3f4a5b',
  name: 'Counterparties',
  icon: 'IconArrowMerge',
  color: 'gray',
  position: 8,
  type: NavigationMenuItemType.PAGE_LAYOUT,
  pageLayoutUniversalIdentifier: 'a1b2c3d4-0023-4e5f-8a9b-0c1d2e3f4a5b',
  parentUniversalIdentifier: 'e9642bf7-1bc2-4735-8d02-54ce09290cd1',
});
