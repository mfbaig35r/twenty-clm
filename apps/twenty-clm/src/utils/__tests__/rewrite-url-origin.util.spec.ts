import { describe, expect, it } from 'vitest';

import { rewriteUrlOrigin } from 'src/utils/rewrite-url-origin.util';

describe('rewriteUrlOrigin', () => {
  it('replaces the host and scheme but keeps the path and query', () => {
    expect(
      rewriteUrlOrigin(
        'http://localhost:8080/cache/files/a/output.docx?x=1',
        'http://host.docker.internal:8080',
      ),
    ).toBe('http://host.docker.internal:8080/cache/files/a/output.docx?x=1');
  });
});
