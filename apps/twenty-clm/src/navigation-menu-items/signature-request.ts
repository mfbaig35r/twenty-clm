import { defineNavigationMenuItem, NavigationMenuItemType } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: '346a4545-817e-4f9d-b49d-b0854da940a7',
  name: 'signature-request',
  icon: 'IconSignature',
  color: 'violet',
  position: 5,
  type: NavigationMenuItemType.OBJECT,
  targetObjectUniversalIdentifier: CLM_OBJECT.signatureRequest,
});
