import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';
import type { z } from 'zod';

import type { CursorCodec } from '../cursor.ts';
import type { TwentyClient } from '../twenty-client.ts';

export type ToolContext = {
  twenty: TwentyClient;
  cursors: CursorCodec;
  /** Content-free hash of the caller's token; binds cursors to the caller. */
  principal: string;
};

export type ToolSpec<Shape extends z.ZodRawShape = z.ZodRawShape> = {
  name: string;
  title: string;
  /** First sentence: what comes back. Second: when not to use it and what to call instead. */
  description: string;
  inputSchema: Shape;
  annotations: ToolAnnotations;
  /** Returns the wire payload in snake_case; throws AdapterError for every expected failure. */
  handler: (
    args: z.infer<z.ZodObject<Shape>>,
    ctx: ToolContext,
  ) => Promise<Record<string, unknown>>;
};

export const READ_ONLY: ToolAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

/** The cursor scope: same caller, same tool, same arguments (cursor aside), or the cursor is refused. */
export const cursorScope = (
  ctx: ToolContext,
  tool: string,
  args: Record<string, unknown>,
): string => {
  const { cursor: _cursor, ...rest } = args;
  const stable = JSON.stringify(rest, Object.keys(rest).sort());
  return `${ctx.principal}:${tool}:${stable}`;
};

/** Reads the upstream cursor or offset out of a signed client cursor; absent means the first page. */
export const upstreamCursor = (
  ctx: ToolContext,
  tool: string,
  args: Record<string, unknown>,
): string | undefined =>
  typeof args.cursor === 'string' && args.cursor
    ? ctx.cursors.decode(args.cursor, cursorScope(ctx, tool, args))
    : undefined;

export const signCursor = (
  ctx: ToolContext,
  tool: string,
  args: Record<string, unknown>,
  upstream: string | null | undefined,
): string | null =>
  upstream ? ctx.cursors.encode(upstream, cursorScope(ctx, tool, args)) : null;

/** Drops undefined values so the route sees only what the caller set. */
export const body = (obj: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
