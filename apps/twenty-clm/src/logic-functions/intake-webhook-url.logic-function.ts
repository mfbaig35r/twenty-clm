import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { getServerRouteUrl } from 'twenty-sdk/utils';

import { INTAKE_EMAIL_RESOLVE_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { type RunContext } from 'src/types/run-context';
import {
  assertCallerIsWorkspaceAdmin,
  authorizationResponse,
} from 'src/utils/assert-caller-can-update.util';

/**
 * The URL an email provider must post inbound mail to. Built here, with the SDK's helper, because only a logic
 * function knows the server's route base; a front component sees the worker's origin, which is wrong in a split
 * deployment. The workspace id travels in the query string so the public resolver knows whose contract to create.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  try {
    await assertCallerIsWorkspaceAdmin(
      event as { userWorkspaceId?: string | null; requestContext?: unknown },
      context,
    );
  } catch (error) {
    const response = authorizationResponse(error);
    if (response) return response;
    throw error;
  }
  const workspaceId = context?.workspaceId ?? null;
  const base = getServerRouteUrl(INTAKE_EMAIL_RESOLVE_UNIVERSAL_IDENTIFIER);
  const url = workspaceId
    ? `${base}?workspaceId=${encodeURIComponent(workspaceId)}`
    : base;
  return new Response(JSON.stringify({ url }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
};

export default defineLogicFunction({
  universalIdentifier: '2f0c7f0e-6a1c-4b2d-9c1e-8c7a5e9d3b41',
  name: 'intake-webhook-url',
  description:
    'The webhook URL to give an email provider for inbound contract requests, built server side',
  timeoutSeconds: 15,
  handler,
  httpRouteTriggerSettings: {
    path: '/intake/webhook-url',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
