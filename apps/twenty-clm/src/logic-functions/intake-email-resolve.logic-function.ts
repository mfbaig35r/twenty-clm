import { createHmac, timingSafeEqual } from 'node:crypto';
import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { INTAKE_EMAIL_RESOLVE_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

export const INTAKE_EMAIL_CREATE_UNIVERSAL_IDENTIFIER =
  'efe4fe7e-9abe-497d-bdb6-d555b26f0431';

type InboundEmail = {
  from?: string;
  subject?: string;
  text?: string;
  html?: string;
  metadata?: { twentyWorkspaceId?: string };
};

/**
 * INT-5: one public endpoint for inbound email webhooks (Postmark, SendGrid Inbound Parse, Mailgun, or a
 * small adapter in front of them). Verifies the HMAC signature over the workspace id and the raw body, picks the
 * workspace from the query string or the payload, and hands a normalised email to intake-email-create there.
 * Fails closed when the secret is missing.
 */
const handler = async (event: RoutePayload) => {
  const secret = process.env.INTAKE_WEBHOOK_SECRET?.trim();
  if (!secret) throw new Error('INTAKE_WEBHOOK_SECRET is not configured');
  const body = (event.body ?? {}) as InboundEmail;
  const fromQuery = event.queryStringParameters.workspaceId;
  const fromBody = body.metadata?.twentyWorkspaceId;
  const workspaceId = fromQuery ?? fromBody;
  if (!workspaceId)
    return new Response(
      JSON.stringify({
        error:
          'workspaceId is required (query string or metadata.twentyWorkspaceId)',
      }),
      { status: 400, headers: { 'content-type': 'application/json' } },
    );
  // The signature covers the workspace id as well as the body: "<workspaceId>\n<raw body>". A signature over the
  // body alone is still accepted when the workspace id came from inside that body, where it was signed; a bare
  // query-string id with a body-only signature is refused, since anyone holding a signed body could re-aim it.
  const provided = event.headers['x-clm-signature'] ?? '';
  const sign = (material: string) =>
    createHmac('sha256', secret).update(material).digest('hex');
  const matches = (expected: string) => {
    const a = Buffer.from(provided);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  };
  const raw = event.rawBody ?? '';
  const valid =
    matches(sign(`${workspaceId}\n${raw}`)) ||
    (fromQuery === undefined && matches(sign(raw)));
  // A Response from the resolver is echoed synchronously and nothing is enqueued.
  if (!valid)
    return new Response(JSON.stringify({ error: 'invalid signature' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    });
  const text = (body.text ?? body.html?.replace(/<[^>]+>/g, ' ') ?? '')
    .replace(/\s+\n/g, '\n')
    .trim();

  return {
    workspaceId,
    targetLogicFunctionUniversalIdentifier:
      INTAKE_EMAIL_CREATE_UNIVERSAL_IDENTIFIER,
    payload: {
      from: body.from ?? 'unknown sender',
      subject: body.subject ?? '',
      text: text.slice(0, 20_000),
    },
  };
};

export default defineLogicFunction({
  universalIdentifier: INTAKE_EMAIL_RESOLVE_UNIVERSAL_IDENTIFIER,
  name: 'intake-email-resolve',
  description:
    'Public inbound-email endpoint: verifies the signature and routes the email to the workspace',
  timeoutSeconds: 10,
  handler,
  serverRouteTriggerSettings: { forwardedRequestHeaders: ['x-clm-signature'] },
});
