import { defineSkill } from 'twenty-sdk/define';

import { versionsGuide } from 'src/guides/versions.guide';

export default defineSkill({
  universalIdentifier: 'd83ee5f6-86a5-4ca3-8edc-384014293f32',
  name: 'clm-versions',
  label: versionsGuide.title,
  icon: 'IconVersions',
  description: versionsGuide.summary,
  content: `# ${versionsGuide.title}\n\n${versionsGuide.body}`,
});
