/** The message of whatever was thrown: an Error's own, or the value as text when something else was thrown. */
export const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);
