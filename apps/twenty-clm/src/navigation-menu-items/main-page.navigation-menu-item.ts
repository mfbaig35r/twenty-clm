import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

export default defineNavigationMenuItem({
  universalIdentifier: '6ad236b3-ff57-4051-98bb-d93be92ed11f',
  name: 'Overview',
  icon: 'IconLayoutDashboard',
  color: 'blue',
  position: 0,
  type: NavigationMenuItemType.PAGE_LAYOUT,
  pageLayoutUniversalIdentifier: '8f6eab64-4260-4265-aa99-c8ac6e37d4e5',
  parentUniversalIdentifier: 'e9642bf7-1bc2-4735-8d02-54ce09290cd1',
});
