import { describe, expect, it } from 'vitest';

import { pickExecuted } from 'src/migration/executed-copy.util';

const body = 'The parties agree as follows. '.repeat(40);

describe('pickExecuted', () => {
  it('picks the signed PDF over the draft Word file', () => {
    const pick = pickExecuted([
      {
        id: 'draft',
        fileType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        text: `DRAFT 3/1\n${body}\nBy: ____________`,
      },
      {
        id: 'signed',
        fileType: 'application/pdf',
        text: `${body}\nIN WITNESS WHEREOF\nBy: /s/ Jane Roe\nChief Executive Officer`,
      },
    ]);
    expect(pick.executedId).toBe('signed');
    expect(pick.signals.find((s) => s.id === 'signed')?.reasons).toEqual([
      'signed (/s/ and a name)',
      'words of execution',
      'a PDF',
    ]);
    expect(pick.signals.find((s) => s.id === 'draft')?.reasons).toEqual([
      'marked as a draft',
      'signature lines left blank',
    ]);
  });

  it('leaves the choice to a person when nothing reads as signed', () => {
    const pick = pickExecuted([
      { id: 'a', fileType: 'application/pdf', text: body },
      { id: 'b', fileType: 'application/pdf', text: body },
    ]);
    expect(pick.executedId).toBeNull();
  });

  it('leaves the choice to a person when two copies read as signed equally', () => {
    const signed = `${body}\nBy: /s/ Jane Roe`;
    const pick = pickExecuted([
      { id: 'a', fileType: 'application/pdf', text: signed },
      { id: 'b', fileType: 'application/pdf', text: signed },
    ]);
    expect(pick.executedId).toBeNull();
  });
});
