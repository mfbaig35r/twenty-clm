import { describe, expect, it } from 'vitest';

import { routeBody } from 'src/utils/route-body.util';

describe('routeBody', () => {
  it('unwraps an HTTP route payload', () => {
    expect(routeBody<{ a: number }>({ body: { a: 1 }, headers: {} })).toEqual({
      a: 1,
    });
  });

  it('passes a bare CLI payload through', () => {
    expect(routeBody<{ a: number }>({ a: 1 })).toEqual({ a: 1 });
  });

  it('tolerates null', () => {
    expect(routeBody(null)).toEqual({});
  });
});
