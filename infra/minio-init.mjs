// Create the CLM buckets on a local MinIO: versioned bucket for every file, object-locked bucket for signed copies.
import { S3Client, CreateBucketCommand, PutBucketVersioningCommand, GetBucketVersioningCommand, PutObjectLockConfigurationCommand, GetObjectLockConfigurationCommand } from '@aws-sdk/client-s3';
const s3 = new S3Client({ region: 'us-east-1', endpoint: process.env.S3_ENDPOINT ?? 'http://localhost:9000', forcePathStyle: true,
  credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID ?? 'minioadmin', secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? 'minioadmin' } });
const mk = async (Bucket, lock) => { try { await s3.send(new CreateBucketCommand({ Bucket, ObjectLockEnabledForBucket: lock })); console.log('created', Bucket); } catch (e) { if (!/BucketAlreadyOwnedByYou|BucketAlreadyExists/.test(e.name)) throw e; console.log('exists', Bucket); } };
await mk('clm-versions', false);
await s3.send(new PutBucketVersioningCommand({ Bucket: 'clm-versions', VersioningConfiguration: { Status: 'Enabled' } }));
console.log('clm-versions versioning:', (await s3.send(new GetBucketVersioningCommand({ Bucket: 'clm-versions' }))).Status);
await mk('clm-signed', true);
await s3.send(new PutObjectLockConfigurationCommand({ Bucket: 'clm-signed', ObjectLockConfiguration: { ObjectLockEnabled: 'Enabled', Rule: { DefaultRetention: { Mode: 'COMPLIANCE', Years: 7 } } } }));
console.log('clm-signed lock:', JSON.stringify((await s3.send(new GetObjectLockConfigurationCommand({ Bucket: 'clm-signed' }))).ObjectLockConfiguration));
