import { defineSkill } from 'twenty-sdk/define';

import { approvalsGuide } from 'src/guides/approvals.guide';

export default defineSkill({
  universalIdentifier: '6391e674-d001-42c0-880b-8eb22c554a6c',
  name: 'clm-approvals',
  label: approvalsGuide.title,
  icon: 'IconCircleCheck',
  description: approvalsGuide.summary,
  content: `# ${approvalsGuide.title}\n\n${approvalsGuide.body}`,
});
