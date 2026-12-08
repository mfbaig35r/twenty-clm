import { createHash, randomUUID } from 'node:crypto';

/**
 * One JSON line per tool call on stderr: who (hashed), what, how it ended, how big, how long. No arguments,
 * no record content, no clause text. A deployment decides retention; the eval harness reads these lines.
 */
export type CallLog = {
  ts: string;
  correlation_id: string;
  principal: string;
  tool: string;
  outcome: 'ok' | string;
  returned: number | null;
  bytes: number;
  ms: number;
};

export const principalHash = (token: string): string =>
  createHash('sha256').update(token).digest('hex').slice(0, 16);

export const newCorrelationId = (): string => randomUUID();

export const writeLog = (
  entry: CallLog,
  sink: (line: string) => void = (l) => process.stderr.write(`${l}\n`),
) => sink(JSON.stringify(entry));
