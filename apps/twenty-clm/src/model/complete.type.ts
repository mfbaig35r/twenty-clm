/** A model as a plain text-in, text-out function: the system prompt and the user message in, the reply out. */
export type Complete = (system: string, user: string) => Promise<string>;

/** Token counts the provider reported for the last completion; null when it reported none. */
export type ModelUsage = {
  inputTokens: number | null;
  outputTokens: number | null;
};
