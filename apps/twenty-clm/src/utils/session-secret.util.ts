import { createHash } from 'node:crypto';

/** Session tokens are signed with a key derived from the OnlyOffice secret, so one variable configures both. */
export const sessionSecret = (onlyofficeJwtSecret: string): Uint8Array =>
  new Uint8Array(
    createHash('sha256')
      .update(`${onlyofficeJwtSecret}:twenty-clm-editor-session`)
      .digest(),
  );
