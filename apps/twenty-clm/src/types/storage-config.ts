export type StorageConfig = {
  endpointInternal: string | undefined;
  endpointPublic: string | undefined;
  region: string;
  bucketVersions: string;
  bucketSigned: string;
  accessKeyId: string;
  secretAccessKey: string;
};
