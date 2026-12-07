import { SignJWT } from 'jose';

import { type EditorSession } from 'src/types/editor-session';
import { sessionSecret } from 'src/utils/session-secret.util';

export const signSessionToken = (
  session: EditorSession,
  onlyofficeJwtSecret: string,
  ttlSeconds: number,
): Promise<string> =>
  new SignJWT({ ...session })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(sessionSecret(onlyofficeJwtSecret));
