import { describe, expect, it } from 'vitest';

import { readStorageConfig } from 'src/utils/read-storage-config.util';

const env = {
  S3_ENDPOINT_INTERNAL: 'http://minio:9000',
  S3_ENDPOINT_PUBLIC: 'http://localhost:9000',
  S3_BUCKET_VERSIONS: 'v',
  S3_BUCKET_SIGNED: 's',
  S3_ACCESS_KEY_ID: 'k',
  S3_SECRET_ACCESS_KEY: 'sec',
};

describe('readStorageConfig', () => {
  it('reads every variable and defaults the region', () => {
    expect(readStorageConfig(env)).toEqual({
      endpointInternal: 'http://minio:9000',
      endpointPublic: 'http://localhost:9000',
      region: 'us-east-1',
      bucketVersions: 'v',
      bucketSigned: 's',
      accessKeyId: 'k',
      secretAccessKey: 'sec',
    });
  });

  it('treats empty endpoints as AWS defaults', () => {
    expect(
      readStorageConfig({
        ...env,
        S3_ENDPOINT_INTERNAL: '',
        S3_ENDPOINT_PUBLIC: '  ',
      }).endpointInternal,
    ).toBeUndefined();
  });

  it('names the missing variable', () => {
    expect(() =>
      readStorageConfig({ ...env, S3_BUCKET_SIGNED: undefined }),
    ).toThrow(/S3_BUCKET_SIGNED/);
  });
});
