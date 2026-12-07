import { type Complete } from 'src/clauses/type-clauses-with-model.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';

/** Token counts the provider reported for the last completion; null when it reported none. */
export type ModelUsage = {
  inputTokens: number | null;
  outputTokens: number | null;
};

/** A chosen provider: the completion function plus what it is, and the usage of its last call. */
export type ChosenModel = {
  complete: Complete;
  model: string;
  provider: string;
  lastUsage: () => ModelUsage | null;
};

export type ModelPurpose =
  'labels' | 'parties' | 'digest' | 'obligations' | 'extraction';

export type ModelCallContext = {
  purpose: ModelPurpose;
  contractId: string | null;
  documentVersionId: string | null;
};

export type ModelCallRecord = {
  purpose: ModelPurpose;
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

/** A box the provider drops its usage into, read by the wrapper after each call. */
export const usageBox = () => {
  let last: ModelUsage | null = null;
  return {
    set: (usage: ModelUsage) => {
      last = usage;
    },
    get: () => last,
    clear: () => {
      last = null;
    },
  };
};

const describe = (error: unknown): string =>
  ((error as Error)?.message ?? String(error)).slice(0, 200);

/**
 * Wraps a chosen model so every completion leaves one MODEL_CALL event on the contract's audit chain:
 * latency, prompt and reply size, the tokens the provider reported, and the error when it failed.
 * Logging never breaks the call: a failed event write is swallowed, the completion's own error is not.
 */
export const withModelLog = (
  chosen: ChosenModel,
  context: ModelCallContext,
  sink: (
    record: ModelCallRecord,
    context: ModelCallContext,
  ) => Promise<unknown> = recordModelCall,
): ChosenModel => {
  const complete: Complete = async (system, user) => {
    const started = Date.now();
    const base = {
      purpose: context.purpose,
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
          error: describe(error),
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
) =>
  recordDocumentEvent({
    eventType: 'MODEL_CALL',
    name: `Model call · ${PURPOSE_LABEL[record.purpose]} · ${(record.ms / 1000).toFixed(1)} s${record.ok ? '' : ' · failed'}`,
    actor: 'Twenty CLM',
    contractId: context.contractId,
    documentVersionId: context.documentVersionId,
    detail: record,
  });
