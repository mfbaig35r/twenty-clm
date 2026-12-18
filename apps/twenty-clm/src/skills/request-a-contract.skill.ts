import { defineSkill } from 'twenty-sdk/define';

import { requestAContractGuide } from 'src/guides/request-a-contract.guide';

export default defineSkill({
  universalIdentifier: '08cd21e8-e0e9-4ed0-9be3-0e4cc2508c05',
  name: 'clm-request-a-contract',
  label: requestAContractGuide.title,
  icon: 'IconFilePlus',
  description: requestAContractGuide.summary,
  content: `# ${requestAContractGuide.title}\n\n${requestAContractGuide.body}`,
});
