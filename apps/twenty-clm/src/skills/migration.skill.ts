import { defineSkill } from 'twenty-sdk/define';

import { migrationGuide } from 'src/guides/migration.guide';

export default defineSkill({
  universalIdentifier: 'f8a0d459-c3f0-4076-a624-80523bd22e78',
  name: 'clm-migration',
  label: migrationGuide.title,
  icon: 'IconFolderUp',
  description: migrationGuide.summary,
  content: `# ${migrationGuide.title}\n\n${migrationGuide.body}`,
});
