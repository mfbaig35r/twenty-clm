import { defineSkill } from 'twenty-sdk/define';

import { reviewExtractedValuesGuide } from 'src/guides/review-extracted-values.guide';

export default defineSkill({
  universalIdentifier: 'c11444ce-c9c1-4baf-9695-facda709d552',
  name: 'clm-review-extracted-values',
  label: reviewExtractedValuesGuide.title,
  icon: 'IconSparkles',
  description: reviewExtractedValuesGuide.summary,
  content: `# ${reviewExtractedValuesGuide.title}\n\n${reviewExtractedValuesGuide.body}`,
});
