import { defineSkill } from 'twenty-sdk/define';

import { gettingAroundGuide } from 'src/guides/getting-around.guide';

export default defineSkill({
  universalIdentifier: '2b78e494-513c-4061-b94b-eb27151f92b3',
  name: 'clm-getting-around',
  label: gettingAroundGuide.title,
  icon: 'IconMap',
  description: gettingAroundGuide.summary,
  content: `# ${gettingAroundGuide.title}\n\n${gettingAroundGuide.body}`,
});
