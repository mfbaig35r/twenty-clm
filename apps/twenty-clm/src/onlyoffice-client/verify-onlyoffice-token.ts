import { jwtVerify, type JWTPayload } from 'jose';

/** Verify a token OnlyOffice sent us (callback body.token or Authorization header). */
export const verifyOnlyofficeToken = async (
  token: string,
  secret: string,
): Promise<JWTPayload> => {
  const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
    algorithms: ['HS256'],
  });
  return payload;
};
