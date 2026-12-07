import { Response } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

export type WritableObject = 'contract' | 'obligation' | 'approval' | 'template' | 'company' | 'person';

export class CallerForbiddenError extends Error {
  constructor(public readonly object: WritableObject, message = `The caller may not change this ${object}`) {
    super(message);
  }
}

type Triggered = { userWorkspaceId?: string | null };

/**
 * Routes called with an API key have nobody behind the run, and Twenty then gives the default client the
 * app's own role rather than the key's. Such calls cannot be checked against workspace roles, so they are
 * refused unless the workspace sets ROUTES_ACCEPT_API_KEYS (development, seeding, trusted integrations).
 */
export const assertPersonBehindRun = (event: Triggered, object: WritableObject, env: Record<string, string | undefined> = process.env): void => {
  if (event.userWorkspaceId) return;
  if ((env.ROUTES_ACCEPT_API_KEYS ?? '').trim().toLowerCase() === 'true') return;
  throw new CallerForbiddenError(object, 'This route acts for a signed-in member. API keys are not accepted unless ROUTES_ACCEPT_API_KEYS is set.');
};

/**
 * Routes do their real work as the app, whose role can write every CLM object. Before they do, this asks
 * Twenty whether the *caller* may update the target record, by issuing an empty update in the caller's own
 * context (their role intersected with the app's): Twenty applies the role check before touching anything, so
 * a viewer gets a permission error and an attorney a no-op. Authorization stays with the workspace roles.
 */
export const assertCallerCanUpdate = async (event: Triggered, object: WritableObject, id: string): Promise<void> => {
  assertPersonBehindRun(event, object);
  const client = new CoreApiClient();
  try {
    if (object === 'contract') await client.mutation({ updateContract: { __args: { id, data: {} }, id: true } });
    else if (object === 'obligation') await client.mutation({ updateObligation: { __args: { id, data: {} }, id: true } });
    else if (object === 'approval') await client.mutation({ updateApproval: { __args: { id, data: {} }, id: true } });
    else if (object === 'company') await client.mutation({ updateCompany: { __args: { id, data: {} }, id: true } });
    else if (object === 'person') await client.mutation({ updatePerson: { __args: { id, data: {} }, id: true } });
    else await client.mutation({ updateTemplate: { __args: { id, data: {} }, id: true } });
  } catch {
    throw new CallerForbiddenError(object);
  }
};

/** 403 body for a route that caught CallerForbiddenError. */
export const forbiddenResponse = (error: CallerForbiddenError) =>
  new Response(JSON.stringify({ error: error.message }), { status: 403, headers: { 'content-type': 'application/json' } });
