import { defineSkill } from 'twenty-sdk/define';

import { signaturesGuide } from 'src/guides/signatures.guide';

export default defineSkill({
  universalIdentifier: '3bbee833-f642-4045-8d51-a5c489a66b41',
  name: 'clm-signatures',
  label: signaturesGuide.title,
  icon: 'IconSignature',
  description: signaturesGuide.summary,
  content: `# ${signaturesGuide.title}\n\n${signaturesGuide.body}`,
});
