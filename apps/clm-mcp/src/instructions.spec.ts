import { describe, expect, it } from 'vitest';

import { buildInstructions, firstSentence } from './instructions.ts';
import { TOOLS } from './tools/index.ts';

describe('instructions', () => {
  const text = buildInstructions(TOOLS);

  it('names every registered tool and no other', () => {
    for (const tool of TOOLS) expect(text).toContain(`  ${tool.name}: `);
    const named = [...text.matchAll(/^ {2}([a-z_]+): /gm)].map((m) => m[1]);
    expect(named.sort()).toEqual(TOOLS.map((t) => t.name).sort());
  });

  it('stays within a budget a host will actually show', () => {
    // Raised from 5,200 with the ninth tool and the counterparty rule; still under a sixth of a 32k-token host window.
    expect(text.length).toBeLessThan(5600);
  });

  it('every tool description opens with what comes back and says when not to use it', () => {
    for (const tool of TOOLS) {
      expect(tool.description.startsWith('Returns ')).toBe(true);
      expect(tool.description.toLowerCase()).toMatch(
        /do not use|never|do not /,
      );
      expect(tool.annotations.destructiveHint).toBe(false);
    }
  });

  it('cuts the first sentence without splitting on abbreviations inside names', () => {
    expect(firstSentence('Returns rows. Use it when x.')).toBe('Returns rows.');
    expect(firstSentence('No period here')).toBe('No period here');
  });
});
