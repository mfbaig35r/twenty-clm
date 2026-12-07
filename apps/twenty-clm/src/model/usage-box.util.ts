import { type ModelUsage } from 'src/model/complete.type';

/** A box the provider drops its usage into, read by the call logger after each completion. */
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
