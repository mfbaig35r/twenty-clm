import { jwtVerify } from 'jose';

import { type EditorSession } from 'src/types/editor-session';
import { sessionSecret } from 'src/utils/session-secret.util';

export const verifySessionToken = async (
  token: string,
  onlyofficeJwtSecret: string,
): Promise<EditorSession> => {
  const { payload } = await jwtVerify(
    token,
    sessionSecret(onlyofficeJwtSecret),
    { algorithms: ['HS256'] },
  );
  const { documentVersionId, contractId, fileName, userName } =
    payload as Partial<EditorSession>;
  if (!documentVersionId || !contractId || !fileName)
    throw new Error('Editor session token is incomplete');
  return {
    documentVersionId,
    contractId,
    fileName,
    userName: userName ?? 'Twenty user',
  };
};
