/**
 * A how-to guide: what a member reads on the How-to page and what the contracts assistant reads as a skill. On-screen
 * words are in **bold**, exactly as the app shows them, so a test can check they still exist.
 */
export type Guide = {
  key: string;
  title: string;
  /** When to use it, in one sentence: the skill's description, so the assistant knows when to reach for it. */
  summary: string;
  /** Markdown. */
  body: string;
};
