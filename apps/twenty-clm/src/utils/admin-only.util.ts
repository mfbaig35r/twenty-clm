import { type RoutePayload, type Response } from 'twenty-sdk/logic-function';

import { type RunContext } from 'src/types/run-context';
import {
  assertCallerIsWorkspaceAdmin,
  authorizationResponse,
} from 'src/utils/assert-caller-can-update.util';

/** For routes only an administrator may call: the refusal to send back, or null when the caller is one. */
export const adminOnly = async (
  event: RoutePayload,
  context?: RunContext,
  assertAdmin = assertCallerIsWorkspaceAdmin,
): Promise<Response | null> => {
  try {
    await assertAdmin(
      event as { userWorkspaceId?: string | null; requestContext?: unknown },
      context,
    );
    return null;
  } catch (error) {
    const response = authorizationResponse(error);
    if (response) return response;
    throw error;
  }
};
