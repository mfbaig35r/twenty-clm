import { CoreApiClient } from 'twenty-client-sdk/core';

import { digestVersion } from 'src/clauses/digest-version.service';
import { resolveVersionParties } from 'src/clauses/resolve-version-parties.service';
import { typeVersionClausesWithModel } from 'src/clauses/type-version-clauses.service';
import { ModelConfigurationError } from 'src/model/model-configuration-error';
import { type ModelPipeline, type ModelStep } from 'src/types/model-pipeline';
import { errorMessage } from 'src/utils/error-message.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';

/**
 * The model steps over a cut version: with a model configured, type what the rules left as Other, resolve the
 * parties and write the digest (with its field proposals). Each step fails on its own and is recorded as a failed
 * model call, so a version whose digest failed can be told apart from one that was never attempted. A model outage
 * never throws. `model` is undefined when no model is configured.
 */
export const runModelSteps = async (
  documentVersionId: string,
  contractId: string,
  client: CoreApiClient = new CoreApiClient({ runAs: 'application' }),
): Promise<{
  model: ModelPipeline | undefined;
  modelTyped: number | undefined;
}> => {
  let modelTyped: number | undefined;
  const model: ModelPipeline = { status: 'off', failed: [] };
  const steps: [ModelStep, () => Promise<void>][] = [
    [
      'labels',
      async () => {
        const typed = await typeVersionClausesWithModel(
          documentVersionId,
          undefined,
          client,
        );
        if (typed.status === 'off') return;
        model.status = 'done';
        if (typed.status === 'done') modelTyped = typed.typed + typed.subjects;
      },
    ],
    [
      'parties',
      async () =>
        void (await resolveVersionParties(
          documentVersionId,
          undefined,
          client,
        )),
    ],
    [
      'digest',
      async () =>
        void (await digestVersion(
          documentVersionId,
          undefined,
          undefined,
          client,
        )),
    ],
  ];
  for (const [step, run] of steps) {
    if (step !== 'labels' && model.status === 'off') break;
    try {
      await run();
    } catch (error) {
      model.status = 'failed';
      model.failed.push(step);
      await recordDocumentEvent(
        {
          eventType: 'MODEL_CALL',
          name: `Model pass failed · ${step}`,
          actor: 'Twenty CLM',
          contractId,
          documentVersionId,
          detail: {
            purpose: step,
            provider: 'pipeline',
            model: '',
            ms: 0,
            ok: false,
            error: errorMessage(error).slice(0, 200),
            promptChars: 0,
            replyChars: 0,
            inputTokens: null,
            outputTokens: null,
          },
        },
        client,
      ).catch(() => undefined);
      // A provider named without a key fails every step the same way; one event says it.
      if (error instanceof ModelConfigurationError) break;
    }
  }
  return { model: model.status === 'off' ? undefined : model, modelTyped };
};
