import { defineSettingsMenuItem } from 'twenty-sdk/define';

import { CLM_SETTINGS_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

/** Settings > Apps > Twenty CLM > Setup. Replaces the generated Variables form with a grouped, explained one. */
export default defineSettingsMenuItem({
  universalIdentifier: '01278b1d-cc08-44ea-b96b-8d95c12a58a7',
  frontComponentUniversalIdentifier:
    CLM_SETTINGS_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
  title: 'Setup',
  icon: 'IconSettings',
  position: 1,
  scope: 'WORKSPACE',
  slug: 'setup',
});
