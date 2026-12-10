import { type CoreApiClient } from 'twenty-client-sdk/core';

import { type Complete } from 'src/model/complete.type';
import { type ChosenModel } from 'src/model/select-model';
import { type ModelPurpose } from 'src/types/model-purpose';
import { type Prompt } from 'src/types/prompt';
import { errorMessage } from 'src/utils/error-message.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';

export type ModelCallContext = {
  purpose: ModelPurpose;
  /** The prompt's version at the time of the call, so output drift can be traced to a prompt edit. */
  promptVersion: string;
  contractId: string | null;
  documentVersionId: string | null;
};

export type ModelCallRecord = {
  purpose: ModelPurpose;
  promptVersion: string;
  provider: string;
  model: string;
  ms: number;
  ok: boolean;
  error?: string;
  promptChars: number;
  replyChars: number;
  inputTokens: number | null;
  outputTokens: number | null;
};

/** The records a version's model calls belong to. */
export type ModelCallSubject = {
  contractId: string | null;
  documentVersionId: string | null;
};

/**
 * Wraps a chosen model so every completion leaves one MODEL_CALL event on the contract's audit chain:
 * latency, prompt and reply size, the tokens the provider reported, the prompt version, and the error when it
 * failed. Logging never breaks the call: a failed event write is swallowed, the completion's own error is not.
 */
export const withModelLog = (
  chosen: ChosenModel,
  prompt: Prompt,
  subject: ModelCallSubject,
  sink: (
    record: ModelCallRecord,
    context: ModelCallContext,
  ) => Promise<unknown> = recordModelCall,
): ChosenModel => {
  const context: ModelCallContext = {
    purpose: prompt.id,
    promptVersion: prompt.version,
    contractId: subject.contractId,
    documentVersionId: subject.documentVersionId,
  };
  const complete: Complete = async (system, user) => {
    const started = Date.now();
    const base = {
      purpose: context.purpose,
      promptVersion: context.promptVersion,
      provider: chosen.provider,
      model: chosen.model,
      promptChars: system.length + user.length,
    };
    try {
      const reply = await chosen.complete(system, user);
      const usage = chosen.lastUsage();
      await sink(
        {
          ...base,
          ms: Date.now() - started,
          ok: true,
          replyChars: reply.length,
          inputTokens: usage?.inputTokens ?? null,
          outputTokens: usage?.outputTokens ?? null,
        },
        context,
      ).catch(() => undefined);
      return reply;
    } catch (error) {
      await sink(
        {
          ...base,
          ms: Date.now() - started,
          ok: false,
          error: errorMessage(error).slice(0, 200),
          replyChars: 0,
          inputTokens: null,
          outputTokens: null,
        },
        context,
      ).catch(() => undefined);
      throw error;
    }
  };
  return { ...chosen, complete };
};

const PURPOSE_LABEL: Record<ModelPurpose, string> = {
  labels: 'clause labels',
  parties: 'parties',
  digest: 'digest and proposals',
  obligations: 'obligations',
  extraction: 'field extraction',
};

/** The event itself: one line a reader can scan, the numbers in the detail. */
export const recordModelCall = (
  record: ModelCallRecord,
  context: ModelCallContext,
  client?: CoreApiClient,
) =>
  recordDocumentEvent(
    {
      eventType: 'MODEL_CALL',
      name: `Model call · ${PURPOSE_LABEL[record.purpose]} · ${(record.ms / 1000).toFixed(1)} s${record.ok ? '' : ' · failed'}`,
      actor: 'Twenty CLM',
      contractId: context.contractId,
      documentVersionId: context.documentVersionId,
      detail: record,
    },
    client,
  );
