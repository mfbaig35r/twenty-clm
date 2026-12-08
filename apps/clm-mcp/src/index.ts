#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

import { tokenProviderFromEnv } from './auth.ts';
import { createCursorCodec } from './cursor.ts';
import { principalHash } from './log.ts';
import { createServer } from './server.ts';
import { createTwentyClient } from './twenty-client.ts';

/**
 * Stdio entry point. Configuration comes from the MCP client's environment block:
 *   TWENTY_URL            the workspace, e.g. http://localhost:2020
 *   TWENTY_TOKEN          a member access token (or an API key, if the workspace accepts keys on routes)
 *   TWENTY_EMAIL/PASSWORD alternatively, member credentials the adapter signs in with and refreshes
 *   CLM_MCP_CURSOR_SECRET optional; without it cursors are valid only for this process's lifetime
 *   CLM_MCP_TIMEOUT_MS    optional upstream timeout, default 25000
 */
const main = async () => {
  const env = process.env;
  const baseUrl = env.TWENTY_URL;
  if (!baseUrl) {
    process.stderr.write('TWENTY_URL is required\n');
    process.exit(2);
  }
  const token = tokenProviderFromEnv(env);
  const twenty = createTwentyClient({
    baseUrl,
    token,
    principalHash,
    timeoutMs: env.CLM_MCP_TIMEOUT_MS
      ? Number(env.CLM_MCP_TIMEOUT_MS)
      : undefined,
  });
  const cursors = createCursorCodec(env.CLM_MCP_CURSOR_SECRET || undefined);
  const server = createServer({ twenty, cursors });
  await server.connect(new StdioServerTransport());
};

main().catch((error) => {
  process.stderr.write(`${(error as Error).message}\n`);
  process.exit(1);
});
