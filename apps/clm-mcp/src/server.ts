import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';

import type { CursorCodec } from './cursor.ts';
import { AdapterError, errorResult } from './errors.ts';
import { buildInstructions } from './instructions.ts';
import { newCorrelationId, writeLog, type CallLog } from './log.ts';
import { TOOLS } from './tools/index.ts';
import type { ToolContext, ToolSpec } from './tools/types.ts';
import type { TwentyClient } from './twenty-client.ts';

export const SERVER_INFO = { name: 'twenty-clm', version: '0.1.0' } as const;

export type ServerDeps = {
  twenty: TwentyClient;
  cursors: CursorCodec;
  log?: (entry: CallLog) => void;
  tools?: readonly ToolSpec[];
  now?: () => number;
};

/**
 * One McpServer with the six tools. Each call: bind the caller, run the tool, answer with the payload as both
 * structured content and a text block (hosts differ in which they show), log size and timing without content,
 * and turn every expected failure into an error result with a stable code.
 */
export const createServer = (deps: ServerDeps): McpServer => {
  const tools = deps.tools ?? TOOLS;
  const now = deps.now ?? Date.now;
  const log = deps.log ?? writeLog;
  const server = new McpServer(SERVER_INFO, {
    instructions: buildInstructions(tools),
    capabilities: { tools: {} },
  });

  for (const spec of tools) {
    server.registerTool(
      spec.name,
      {
        title: spec.title,
        description: spec.description,
        inputSchema: spec.inputSchema,
        annotations: spec.annotations,
      },
      async (args): Promise<CallToolResult> => {
        const started = now();
        const correlationId = newCorrelationId();
        let principal = 'unknown';
        try {
          principal = await deps.twenty.principal();
          const ctx: ToolContext = {
            twenty: deps.twenty,
            cursors: deps.cursors,
            principal,
          };
          const payload = await spec.handler(args as never, ctx);
          const text = JSON.stringify(payload);
          log({
            ts: new Date(started).toISOString(),
            correlation_id: correlationId,
            principal,
            tool: spec.name,
            outcome: 'ok',
            returned:
              typeof payload.returned === 'number' ? payload.returned : null,
            bytes: Buffer.byteLength(text),
            ms: now() - started,
          });
          return {
            content: [{ type: 'text', text }],
            structuredContent: payload,
          };
        } catch (error) {
          const adapterError =
            error instanceof AdapterError
              ? error
              : new AdapterError(
                  'internal',
                  'The adapter failed to complete the call',
                  false,
                  'Report the correlation id to the operator',
                );
          if (!(error instanceof AdapterError))
            process.stderr.write(
              `${JSON.stringify({ correlation_id: correlationId, tool: spec.name, failure: String((error as Error)?.stack ?? error) })}\n`,
            );
          const result = errorResult(adapterError, correlationId);
          log({
            ts: new Date(started).toISOString(),
            correlation_id: correlationId,
            principal,
            tool: spec.name,
            outcome: adapterError.code,
            returned: null,
            bytes: Buffer.byteLength(
              result.content[0]?.type === 'text' ? result.content[0].text : '',
            ),
            ms: now() - started,
          });
          return result;
        }
      },
    );
  }
  return server;
};
