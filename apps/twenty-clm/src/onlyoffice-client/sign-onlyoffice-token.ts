import { SignJWT } from 'jose';

/** OnlyOffice validates editor configs and callbacks with an HS256 JWT over the shared secret. */
export const signOnlyofficeToken = (
  payload: Record<string, unknown>,
  secret: string,
): Promise<string> =>
  new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .sign(new TextEncoder().encode(secret));
