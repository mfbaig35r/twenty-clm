import { defineWorkflow } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

const NDA_SELF_SERVICE_FUNCTION = 'b7c8d9e0-f1a2-4b3c-8d4e-5f6a7b8c9d0e';
const IDS = { workflow: 'c9d0e1f2-a3b4-4c5d-9e6f-7a8b9c0d1e2f', trigger: 'd0e1f2a3-b4c5-4d6e-8f7a-8b9c0d1e2f3a', run: 'e1f2a3b4-c5d6-4e7f-9a8b-9c0d1e2f3a4b' };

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
      settings: { objectUniversalIdentifier: CLM_OBJECT.contract, action: 'created' },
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
