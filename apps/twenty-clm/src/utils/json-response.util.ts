import { Response } from 'twenty-sdk/logic-function';

/** A JSON body with its status, the way every route in the app answers. */
export const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
