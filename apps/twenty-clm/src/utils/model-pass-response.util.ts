import { type Response } from 'twenty-sdk/logic-function';

import { ModelConfigurationError } from 'src/model/model-configuration-error';
import { type ModelPassResult } from 'src/types/model-pass-result';
import { errorMessage } from 'src/utils/error-message.util';
import { jsonResponse } from 'src/utils/json-response.util';

/** The provider answered with an HTTP error: the message is "<Provider> API <status>: <body>". */
const PROVIDER_ERROR = /API \d{3}/;

/**
 * Runs one model pass for a route and turns what it came back with into the route's answer: the pass's own
 * result on `done`, otherwise 409 when the model is off, not configured, the version is not cut or not the
 * latest, 404 for an unknown version, and 502 when the provider itself failed (the message names the provider
 * and its status, which is the caller's to read, not a 500). Anything else is rethrown.
 */
export const respondToModelPass = async <T>(
  run: () => Promise<ModelPassResult<T>>,
  messages: { off: string },
): Promise<Response | ({ status: 'done' } & T)> => {
  let result: ModelPassResult<T>;
  try {
    result = await run();
  } catch (error) {
    if (error instanceof ModelConfigurationError)
      return jsonResponse({ error: error.message }, 409);
    if (PROVIDER_ERROR.test(errorMessage(error)))
      return jsonResponse({ error: errorMessage(error).slice(0, 600) }, 502);
    throw error;
  }
  switch (result.status) {
    case 'off':
      return jsonResponse({ error: messages.off }, 409);
    case 'not-found':
      return jsonResponse({ error: 'Document version not found' }, 404);
    case 'no-clauses':
      return jsonResponse(
        { error: 'Cut the version into clauses first (POST /s/clauses/index)' },
        409,
      );
    case 'not-latest':
      return jsonResponse(
        {
          error:
            'Obligations are read from the latest version of a contract; this is an older one',
        },
        409,
      );
    case 'done':
      return result;
  }
};
