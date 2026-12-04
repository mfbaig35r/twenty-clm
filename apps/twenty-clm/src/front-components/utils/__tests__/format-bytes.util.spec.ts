import { describe, expect, it } from 'vitest';

import { formatBytes } from 'src/front-components/utils/format-bytes.util';

describe('formatBytes', () => {
  it('keeps bytes whole and scales larger sizes', () => {
    expect(formatBytes(59)).toBe('59 B');
    expect(formatBytes(1234)).toBe('1.2 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
  });

  it('renders unknown sizes as a dash', () => {
    expect(formatBytes(null)).toBe('–');
    expect(formatBytes(-1)).toBe('–');
  });
});
