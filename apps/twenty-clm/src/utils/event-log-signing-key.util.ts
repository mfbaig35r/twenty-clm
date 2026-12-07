import { createHash } from 'node:crypto';

/** Key for signing log exports. Its own variable when set; otherwise derived from the editor secret so dev needs one secret. */
export const eventLogSigningKey = (
  env: Record<string, string | undefined> = process.env,
): Buffer => {
  const secret =
    env.EVENT_LOG_SIGNING_SECRET?.trim() || env.ONLYOFFICE_JWT_SECRET?.trim();
  if (!secret)
    throw new Error(
      'EVENT_LOG_SIGNING_SECRET (or ONLYOFFICE_JWT_SECRET) is not configured. Set it under Settings > Apps > Twenty CLM > Variables.',
    );
  return createHash('sha256').update(`${secret}:twenty-clm-event-log`).digest();
};
