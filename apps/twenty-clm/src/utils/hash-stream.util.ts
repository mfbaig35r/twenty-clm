import { createHash } from 'node:crypto';
import { type Readable } from 'node:stream';

type StreamDigest = { sha256: string; sizeBytes: number };

/** SHA-256 and byte count of a readable stream, without buffering the whole file. */
export const hashStream = async (stream: Readable): Promise<StreamDigest> => {
  const hash = createHash('sha256');
  let sizeBytes = 0;

  for await (const chunk of stream) {
    const buffer =
      typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer);
    hash.update(buffer);
    sizeBytes += buffer.length;
  }

  return { sha256: hash.digest('hex'), sizeBytes };
};
