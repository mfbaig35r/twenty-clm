import { defineWorkflow } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

const APPROVAL_REQUEST_FUNCTION = '1e0ed5d7-d755-42a1-87f9-805ce037d9de';
const IDS = {
  workflow: 'a1370424-fc6f-4991-b921-dd3b4eb3f82a',
  trigger: '5f6e7398-3700-47e2-8816-d49933bffa55',
  request: '8d2df7ab-06ae-4b71-9856-4b88a63fa6b8',
};

/**
 * Shipped example: "Request approval" from a contract's menu. Legal ops duplicate this in the builder
 * to add their own conditions (value thresholds, contract type) in front of the same action.
 */
export default defineWorkflow({
  universalIdentifier: IDS.workflow,
  name: 'Request approval',
  version: {
    trigger: {
      universalIdentifier: IDS.trigger,
      type: 'MANUAL',
      settings: {
        availability: {
          type: 'SINGLE_RECORD',
          objectUniversalIdentifier: CLM_OBJECT.contract,
        },
        icon: 'IconCircleCheck',
        isPinned: true,
      },
      nextStepIds: [IDS.request],
    },
    steps: [
      {
        universalIdentifier: IDS.request,
        name: 'Open an approval step',
        type: 'LOGIC_FUNCTION',
        logicFunctionUniversalIdentifier: APPROVAL_REQUEST_FUNCTION,
        input: { contractId: '{{trigger.id}}' },
        nextStepIds: [],
      },
    ],
  },
});
