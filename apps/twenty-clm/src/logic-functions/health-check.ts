import {
  GetBucketVersioningCommand,
  GetObjectLockConfigurationCommand,
  HeadBucketCommand,
} from '@aws-sdk/client-s3';
import { defineHealthCheck } from 'twenty-sdk/define';

import { HEALTH_CHECK_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { createS3Client } from 'src/s3-client/create-s3-client';
import { errorMessage } from 'src/utils/error-message.util';
import { readStorageConfig } from 'src/utils/read-storage-config.util';

/** Seven years, the retention the audit export promises. */
const MIN_RETENTION_DAYS = 7 * 365;

/** Storage is the one thing only the app can check: reachable buckets, versioning on, object lock on signed copies. */
export default defineHealthCheck({
  universalIdentifier: HEALTH_CHECK_UNIVERSAL_IDENTIFIER,
  name: 'health-check',
  handler: async () => {
    let config;
    try {
      config = readStorageConfig();
    } catch (error) {
      return {
        status: 'ERROR',
        title: 'Storage is not configured',
        description: errorMessage(error),
        action: { label: 'Open variables', location: '#variables' },
      };
    }

    const s3 = createS3Client(config, 'internal');
    try {
      await s3.send(new HeadBucketCommand({ Bucket: config.bucketVersions }));
      await s3.send(new HeadBucketCommand({ Bucket: config.bucketSigned }));
    } catch (error) {
      return {
        status: 'ERROR',
        title: 'Storage buckets are not reachable',
        description: errorMessage(error),
        action: { label: 'Open variables', location: '#variables' },
      };
    }

    const versioning = await s3.send(
      new GetBucketVersioningCommand({ Bucket: config.bucketVersions }),
    );
    if (versioning.Status !== 'Enabled') {
      return {
        status: 'WARNING',
        title: `Versioning is off on ${config.bucketVersions}`,
        description:
          'Overwrites would destroy history. Enable bucket versioning.',
      };
    }

    try {
      const lock = await s3.send(
        new GetObjectLockConfigurationCommand({ Bucket: config.bucketSigned }),
      );
      if (lock.ObjectLockConfiguration?.ObjectLockEnabled !== 'Enabled') {
        return {
          status: 'WARNING',
          title: `Object lock is off on ${config.bucketSigned}`,
          description: 'Signed copies would not be write-once.',
        };
      }
      // Lock enabled is not lock applied: without a default retention, a new object is locked only when the
      // writer says so. The exports and signed copies rely on the bucket's default.
      const retention = lock.ObjectLockConfiguration?.Rule?.DefaultRetention;
      const days = (retention?.Days ?? 0) + (retention?.Years ?? 0) * 365;
      if (!retention?.Mode || days < MIN_RETENTION_DAYS) {
        return {
          status: 'WARNING',
          title: `No default retention on ${config.bucketSigned}`,
          description: retention?.Mode
            ? `Default retention is ${days} days; signed copies and exports need at least ${MIN_RETENTION_DAYS} (seven years).`
            : 'Objects are locked only when the writer asks; set a default retention of at least seven years in COMPLIANCE mode.',
        };
      }
    } catch {
      return {
        status: 'WARNING',
        title: `Object lock is off on ${config.bucketSigned}`,
        description: 'Signed copies would not be write-once.',
      };
    }

    return { status: 'OK' };
  },
});
