import { describe, expect, it } from 'vitest';

import { jsonResponse } from 'src/utils/json-response.util';

describe('jsonResponse', () => {
  it('serialises the body as JSON with the status and content type', () => {
    const response = jsonResponse({ error: 'nope' }, 409);
    expect(response.status).toBe(409);
    expect(response.headers?.['content-type']).toBe('application/json');
    expect(JSON.parse(String(response.body))).toEqual({ error: 'nope' });
    expect(jsonResponse({ ok: true }).status).toBe(200);
  });
});
