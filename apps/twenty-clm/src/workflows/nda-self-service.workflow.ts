import { defineWorkflow } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

const NDA_SELF_SERVICE_FUNCTION = '04a80541-4fe2-4882-9bf3-de5fee24f6ad';
const IDS = {
  workflow: 'ef35860f-01cb-413b-a180-e78642325afd',
  trigger: 'd39e342d-846b-4c77-8d73-cb5a297bb4cc',
  run: 'caa458b2-3320-4f99-987b-9e698f5c5bff',
};

/**
 * Shipped workflow: every new contract is offered to the NDA self-service function, which acts only on
 * NDA requests under the cap with a house template. Legal ops can pause it, or duplicate it in the builder
 * to change the trigger.
 */
export default defineWorkflow({
  universalIdentifier: IDS.workflow,
  name: 'NDA self-service',
  version: {
    trigger: {
      universalIdentifier: IDS.trigger,
      type: 'DATABASE_EVENT',
      settings: {
        objectUniversalIdentifier: CLM_OBJECT.contract,
        action: 'created',
      },
      nextStepIds: [IDS.run],
    },
    steps: [
      {
        universalIdentifier: IDS.run,
        name: 'Draft and request approval when eligible',
        type: 'LOGIC_FUNCTION',
        logicFunctionUniversalIdentifier: NDA_SELF_SERVICE_FUNCTION,
        input: { contractId: '{{trigger.recordId}}' },
        nextStepIds: [],
      },
    ],
  },
});
