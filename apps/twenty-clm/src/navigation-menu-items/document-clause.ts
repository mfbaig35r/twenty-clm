import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import { LEGAL_LIBRARY_FOLDER_NAVIGATION_MENU_ITEM_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: '61041c10-36c8-401f-bc8f-d91627401f67',
  name: 'Document clauses',
  icon: 'IconListNumbers',
  color: 'gray',
  position: 6,
  type: NavigationMenuItemType.OBJECT,
  targetObjectUniversalIdentifier: CLM_OBJECT.documentClause,
  parentUniversalIdentifier:
    LEGAL_LIBRARY_FOLDER_NAVIGATION_MENU_ITEM_UNIVERSAL_IDENTIFIER,
});
