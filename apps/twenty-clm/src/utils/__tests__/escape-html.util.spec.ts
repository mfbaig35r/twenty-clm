import { describe, expect, it } from 'vitest';

import { escapeHtml } from 'src/utils/escape-html.util';

describe('escapeHtml', () => {
  it('neutralises markup in an error message', () => {
    expect(escapeHtml('<script>alert("x")</script> & \'q\'')).toBe(
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;q&#39;',
    );
  });
});
