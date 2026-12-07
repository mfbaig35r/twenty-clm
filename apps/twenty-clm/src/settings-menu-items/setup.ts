import { defineSettingsMenuItem } from 'twenty-sdk/define';

/** Settings > Apps > Twenty CLM > Setup. Replaces the generated Variables form with a grouped, explained one. */
export default defineSettingsMenuItem({
  universalIdentifier: '01278b1d-cc08-44ea-b96b-8d95c12a58a7',
  frontComponentUniversalIdentifier: 'e8cdcbcd-0c38-4549-8c80-0e7a35b5e1b3',
  title: 'Setup',
  icon: 'IconSettings',
  position: 1,
  scope: 'WORKSPACE',
  slug: 'setup',
});
