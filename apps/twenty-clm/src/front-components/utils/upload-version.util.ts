import { RestApiClient } from 'twenty-client-sdk/rest';

type SignUploadResponse = { uploadUrl: string; storageKey: string };
type CreateVersionResponse = {
  id: string;
  name: string;
  versionNumber: number;
  sha256: string;
  sizeBytes: number;
};

/**
 * Upload a file as the next version of a contract:
 * sign → PUT the bytes straight to storage → ask the app to hash and record it.
 * The browser never touches storage credentials; the app never buffers the file through Twenty.
 */
export const uploadVersion = async (
  contractId: string,
  file: File,
  options: { source: 'INTERNAL' | 'COUNTERPARTY'; note: string },
): Promise<CreateVersionResponse> => {
  const api = new RestApiClient();
  const contentType = file.type || 'application/octet-stream';

  const { uploadUrl, storageKey } = await api.post<SignUploadResponse>(
    '/s/storage/sign-upload',
    {
      contractId,
      fileName: file.name,
      contentType,
    },
  );

  const put = await fetch(uploadUrl, {
    method: 'PUT',
    body: await file.arrayBuffer(),
    headers: { 'content-type': contentType },
  });
  if (!put.ok) {
    throw new Error(`Storage refused the upload (${put.status})`);
  }

  return api.post<CreateVersionResponse>('/s/versions/create', {
    contractId,
    storageKey,
    fileName: file.name,
    contentType,
    source: options.source,
    authoringSurface: 'UPLOAD',
    note: options.note,
  });
};
