import { defineSkill } from 'twenty-sdk/define';

import { obligationsAndRenewalsGuide } from 'src/guides/obligations-and-renewals.guide';

export default defineSkill({
  universalIdentifier: 'ea0a459a-2372-404e-977b-785106580eb4',
  name: 'clm-obligations-and-renewals',
  label: obligationsAndRenewalsGuide.title,
  icon: 'IconCalendarDue',
  description: obligationsAndRenewalsGuide.summary,
  content: `# ${obligationsAndRenewalsGuide.title}\n\n${obligationsAndRenewalsGuide.body}`,
});
