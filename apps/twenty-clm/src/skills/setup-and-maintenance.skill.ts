import { defineSkill } from 'twenty-sdk/define';

import { setupAndMaintenanceGuide } from 'src/guides/setup-and-maintenance.guide';

export default defineSkill({
  universalIdentifier: '2148662c-ddee-4a7c-81bb-5641bb99fabd',
  name: 'clm-setup-and-maintenance',
  label: setupAndMaintenanceGuide.title,
  icon: 'IconSettings',
  description: setupAndMaintenanceGuide.summary,
  content: `# ${setupAndMaintenanceGuide.title}\n\n${setupAndMaintenanceGuide.body}`,
});
