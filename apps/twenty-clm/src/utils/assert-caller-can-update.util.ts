import { Response } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { MetadataApiClient } from 'twenty-client-sdk/metadata';

import { APPLICATION_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { type RunContext } from 'src/types/run-context';

export type WritableObject =
  'contract' | 'obligation' | 'approval' | 'template' | 'company' | 'person';

export class CallerForbiddenError extends Error {
  constructor(
    public readonly object: WritableObject | 'workspace settings',
    message = `The caller may not change this ${object}`,
  ) {
    super(message);
  }
}

export class RecordNotFoundError extends Error {
  constructor(
    public readonly object: string,
    message = `${object} not found`,
  ) {
    super(message);
  }
}

type Triggered = { userWorkspaceId?: string | null; requestContext?: unknown };

/** What a failed Twenty call means, read from the GraphQL error codes the platform sets. */
export type GraphqlFailure = 'forbidden' | 'not-found' | 'other';

export const classifyGraphqlError = (error: unknown): GraphqlFailure => {
  const errors =
    (
      error as {
        errors?: {
          message?: string;
          extensions?: { code?: string; subCode?: string };
        }[];
      }
    )?.errors ?? [];
  const codes = errors
    .flatMap((e) => [e.extensions?.code, e.extensions?.subCode])
    .filter(Boolean);
  if (codes.includes('FORBIDDEN') || codes.includes('PERMISSION_DENIED'))
    return 'forbidden';
  if (codes.includes('NOT_FOUND') || codes.includes('RECORD_NOT_FOUND'))
    return 'not-found';
  const text =
    errors.map((e) => e.message ?? '').join(' ') ||
    (error instanceof Error ? error.message : '');
  if (/does not have permission|forbidden/i.test(text)) return 'forbidden';
  if (/record not found/i.test(text)) return 'not-found';
  return 'other';
};

/**
 * Routes called with an API key have nobody behind the run, and Twenty then gives the default client the
 * app's own role rather than the key's. Such calls cannot be checked against workspace roles, so they are
 * refused unless the workspace sets ROUTES_ACCEPT_API_KEYS (development, seeding, trusted integrations).
 * A workflow run started by a member carries that member in the run context and counts as a person.
 */
export const assertPersonBehindRun = (
  event: Triggered,
  object: WritableObject | 'workspace settings',
  env: Record<string, string | undefined> = process.env,
  context?: RunContext | null,
): void => {
  if (
    event.userWorkspaceId ||
    context?.userWorkspaceId ||
    context?.workspaceMemberId
  )
    return;
  if ((env.ROUTES_ACCEPT_API_KEYS ?? '').trim().toLowerCase() === 'true')
    return;
  throw new CallerForbiddenError(
    object,
    'This route acts for a signed-in member. API keys are not accepted unless ROUTES_ACCEPT_API_KEYS is set.',
  );
};

/**
 * The caller's own client, for writes to workspace objects (contracts, obligations, approvals, templates, companies,
 * people). Twenty applies the caller's role, including row rules, at the write itself, so no probe is needed and
 * nothing is touched that the write does not touch. API keys have no person behind them and are refused unless the
 * workspace opted in; a workflow run started by a member counts as that member.
 */
export const callerClient = (
  event: Triggered,
  object: WritableObject,
  context?: RunContext | null,
): CoreApiClient => {
  assertPersonBehindRun(event, object, process.env, context);
  return new CoreApiClient();
};

/**
 * Runs a write in the caller's context and turns the platform's answer into the route's errors: a permission
 * refusal becomes Forbidden, a record the caller cannot see becomes Not Found, anything else is rethrown.
 */
export const asCaller = async <T>(
  object: WritableObject,
  run: () => Promise<T>,
): Promise<T> => {
  try {
    return await run();
  } catch (error) {
    const kind = classifyGraphqlError(error);
    if (kind === 'forbidden') throw new CallerForbiddenError(object);
    if (kind === 'not-found') throw new RecordNotFoundError(object);
    throw error;
  }
};

/**
 * For routes that write only app-owned objects (versions, clauses, facts, proposals) or issue a signed URL, there
 * is no workspace write to carry the authorization, so this asks Twenty whether the *caller* may update the
 * target record by issuing an empty update in the caller's own context. Twenty applies the role check before
 * touching anything, so a viewer gets a permission error and an attorney a no-op; the no-op still moves the
 * record's updatedAt (upstream ask 9). Routes that do write a workspace object use callerClient instead.
 * A permission error becomes Forbidden, a missing record Not Found; anything else (network, rate limit) is rethrown.
 */
export const assertCallerCanUpdate = async (
  event: Triggered,
  object: WritableObject,
  id: string,
  context?: RunContext | null,
): Promise<void> => {
  assertPersonBehindRun(event, object, process.env, context);
  const client = new CoreApiClient();
  try {
    if (object === 'contract')
      await client.mutation({
        updateContract: { __args: { id, data: {} }, id: true },
      });
    else if (object === 'obligation')
      await client.mutation({
        updateObligation: { __args: { id, data: {} }, id: true },
      });
    else if (object === 'approval')
      await client.mutation({
        updateApproval: { __args: { id, data: {} }, id: true },
      });
    else if (object === 'company')
      await client.mutation({
        updateCompany: { __args: { id, data: {} }, id: true },
      });
    else if (object === 'person')
      await client.mutation({
        updatePerson: { __args: { id, data: {} }, id: true },
      });
    else
      await client.mutation({
        updateTemplate: { __args: { id, data: {} }, id: true },
      });
  } catch (error) {
    const kind = classifyGraphqlError(error);
    if (kind === 'forbidden') throw new CallerForbiddenError(object);
    if (kind === 'not-found') throw new RecordNotFoundError(object);
    throw error;
  }
};

/**
 * Per-version routes (typing, parties, digest, obligations) act on the version's contract: the caller must be
 * allowed to update that contract. Returns the contract id for the route to use.
 */
export const assertCallerCanUpdateVersionContract = async (
  event: Triggered,
  documentVersionId: string,
  context?: RunContext | null,
): Promise<string> => {
  let contractId: string | null | undefined;
  try {
    const { documentVersion } = await new CoreApiClient({
      runAs: 'application',
    }).query({
      documentVersion: {
        __args: { filter: { id: { eq: documentVersionId } } },
        id: true,
        contractId: true,
      },
    });
    contractId = documentVersion?.contractId;
  } catch (error) {
    if (classifyGraphqlError(error) === 'not-found')
      throw new RecordNotFoundError('document version');
    throw error;
  }
  if (!contractId) throw new RecordNotFoundError('document version');
  await assertCallerCanUpdate(event, 'contract', contractId, context);
  return contractId;
};

/**
 * Workspace-wide routes (backfills, sweeps, exports) are for the people who administer the app. The test is
 * whether the caller may read the app's own settings: Twenty grants that to roles holding the Workspace Apps
 * permission, and refuses everyone else, in the caller's context.
 */
export const assertCallerIsWorkspaceAdmin = async (
  event: Triggered,
  context?: RunContext | null,
): Promise<void> => {
  assertPersonBehindRun(event, 'workspace settings', process.env, context);
  try {
    await new MetadataApiClient().query({
      findOneApplication: {
        __args: { universalIdentifier: APPLICATION_UNIVERSAL_IDENTIFIER },
        id: true,
        applicationVariables: { key: true },
      },
    });
  } catch (error) {
    if (classifyGraphqlError(error) === 'forbidden')
      throw new CallerForbiddenError(
        'workspace settings',
        'This route is for workspace administrators (a role with the Workspace Apps permission).',
      );
    throw error;
  }
};

/** 403 body for a route that caught CallerForbiddenError. */
export const forbiddenResponse = (error: CallerForbiddenError) =>
  new Response(JSON.stringify({ error: error.message }), {
    status: 403,
    headers: { 'content-type': 'application/json' },
  });

/** 404 body for a route that caught RecordNotFoundError. */
export const notFoundResponse = (error: RecordNotFoundError) =>
  new Response(JSON.stringify({ error: error.message }), {
    status: 404,
    headers: { 'content-type': 'application/json' },
  });

/** Maps the two expected authorization outcomes to responses; rethrows everything else. */
export const authorizationResponse = (error: unknown): Response | null => {
  if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
  if (error instanceof RecordNotFoundError) return notFoundResponse(error);
  return null;
};
