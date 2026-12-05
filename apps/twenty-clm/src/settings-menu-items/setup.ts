import { defineSettingsMenuItem } from 'twenty-sdk/define';

/** Settings > Apps > Twenty CLM > Setup. Replaces the generated Variables form with a grouped, explained one. */
export default defineSettingsMenuItem({
  universalIdentifier: 'f6a7b8c9-d0e1-4f2a-9b3c-4d5e6f7a8b9c',
  frontComponentUniversalIdentifier: 'e5f6a7b8-c9d0-4e1f-8a2b-3c4d5e6f7a8b',
  title: 'Setup',
  icon: 'IconSettings',
  position: 1,
  scope: 'WORKSPACE',
  slug: 'setup',
});
