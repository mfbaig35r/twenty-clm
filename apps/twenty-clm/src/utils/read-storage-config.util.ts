import { type StorageConfig } from 'src/types/storage-config';

const required = (
  env: Record<string, string | undefined>,
  key: string,
): string => {
  const value = env[key]?.trim();
  if (!value) {
    throw new Error(
      `${key} is not configured. Set it under Settings > Apps > Twenty CLM > Variables.`,
    );
  }
  return value;
};

/** Single place that reads the storage variables, so no logic function touches process.env for secrets. */
export const readStorageConfig = (
  env: Record<string, string | undefined> = process.env,
): StorageConfig => ({
  endpointInternal: env.S3_ENDPOINT_INTERNAL?.trim() || undefined,
  endpointPublic: env.S3_ENDPOINT_PUBLIC?.trim() || undefined,
  region: env.S3_REGION?.trim() || 'us-east-1',
  bucketVersions: required(env, 'S3_BUCKET_VERSIONS'),
  bucketSigned: required(env, 'S3_BUCKET_SIGNED'),
  accessKeyId: required(env, 'S3_ACCESS_KEY_ID'),
  secretAccessKey: required(env, 'S3_SECRET_ACCESS_KEY'),
});
