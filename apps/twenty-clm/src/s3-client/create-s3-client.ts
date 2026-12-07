import { S3Client } from '@aws-sdk/client-s3';

import { type StorageConfig } from 'src/types/storage-config';

/**
 * 'internal' clients do the work (get, put, head) from inside Twenty's runtime.
 * 'public' clients only mint presigned URLs that a browser will follow, so they
 * must be signed against the endpoint the browser sees.
 */
export const createS3Client = (
  config: StorageConfig,
  side: 'internal' | 'public',
): S3Client => {
  const endpoint =
    side === 'internal' ? config.endpointInternal : config.endpointPublic;

  return new S3Client({
    region: config.region,
    endpoint,
    forcePathStyle: endpoint !== undefined,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
};
