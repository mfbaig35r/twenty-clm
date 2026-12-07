const DEFAULT_FLOOR = 0.8;

/** The confidence a proposal needs before the app may accept it on its own. One reading of the setting, for the accept and the revert alike. */
export const autoAcceptFloor = (
  env: Record<string, string | undefined> = process.env,
): number => Number(env.AUTO_ACCEPT_MIN_CONFIDENCE ?? '') || DEFAULT_FLOOR;
