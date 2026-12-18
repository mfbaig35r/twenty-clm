import { defineSkill } from 'twenty-sdk/define';

import { draftingGuide } from 'src/guides/drafting.guide';

export default defineSkill({
  universalIdentifier: '4c06923e-03b4-4dda-952d-7a9d0ce727ae',
  name: 'clm-drafting',
  label: draftingGuide.title,
  icon: 'IconFileText',
  description: draftingGuide.summary,
  content: `# ${draftingGuide.title}\n\n${draftingGuide.body}`,
});
