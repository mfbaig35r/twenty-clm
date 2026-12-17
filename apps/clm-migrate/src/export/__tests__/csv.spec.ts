import { describe, expect, it } from 'vitest';

import { parseCsv } from '../csv.ts';

describe('parseCsv', () => {
  it('reads quotes, doubled quotes, commas and line breaks inside fields', () => {
    expect(
      parseCsv(
        '﻿Name,Notes\r\n"Acme, Inc. MSA","Said ""fine""\nthen signed"\r\n\r\nNDA,\n',
      ),
    ).toEqual([
      ['Name', 'Notes'],
      ['Acme, Inc. MSA', 'Said "fine"\nthen signed'],
      ['NDA', ''],
    ]);
  });
});
