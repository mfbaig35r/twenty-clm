import { describe, expect, it } from 'vitest';

import {
  clusterByKey,
  companyKey,
  jaroWinkler,
  looksLikePersonName,
  nearlySameKey,
  personKey,
} from 'src/consolidation/name-key.util';

describe('companyKey', () => {
  it('drops case, punctuation, legal form and jurisdiction descriptors', () => {
    expect(companyKey('GE Fuel Cell Systems, L.L.C')).toBe(
      'ge fuel cell systems',
    );
    expect(companyKey('GE FUEL CELL SYSTEMS, LLC')).toBe(
      'ge fuel cell systems',
    );
    expect(companyKey('STREAM U.S. DATA CENTERS, LLC')).toBe(
      'stream us data centers',
    );
    expect(companyKey('STREAM US DATA CENTERS, LLC')).toBe(
      'stream us data centers',
    );
    expect(companyKey('Mechanical Technology Incorporated')).toBe(
      'mechanical technology',
    );
    expect(
      companyKey('MECHANICAL TECHNOLOGY INCORPORATED a New York Corporation'),
    ).toBe('mechanical technology');
    expect(companyKey('Emergent Power Inc.')).toBe('emergent power');
    expect(companyKey('Morgan Stanley & Co. LLC')).toBe('morgan stanley and');
  });
  it('keeps distinct companies distinct', () => {
    expect(companyKey('Campus Associates XI LLC')).not.toBe(
      companyKey('Campus Associates XII LLC'),
    );
    expect(companyKey('Wal-Mart Stores, Inc')).not.toBe(
      companyKey('Walmart Inc'),
    );
  });
});

describe('nearlySameKey', () => {
  it('catches a transposition but not a different company', () => {
    expect(
      jaroWinkler('antaeus enterprises', 'anteaus enterprises'),
    ).toBeGreaterThan(0.93);
    expect(
      nearlySameKey(
        companyKey('Antaeus Enterprises, Inc'),
        companyKey('Anteaus Enterprises, Inc.'),
      ),
    ).toBe(true);
    expect(
      nearlySameKey(
        companyKey('Emergent Power Inc'),
        companyKey('Emerging Power Inc.'),
      ),
    ).toBe(true);
    expect(nearlySameKey('ge on site power', 'ge power systems equities')).toBe(
      false,
    );
    expect(nearlySameKey('generate lending', 'generate ppl spv i')).toBe(false);
    expect(nearlySameKey('campus associates xi', 'campus associates xii')).toBe(
      false,
    );
  });
});

describe('personKey', () => {
  it('ignores middle initials and honorifics', () => {
    expect(personKey('Andrew J.', 'Marsh')).toBe(personKey('Andrew', 'Marsh'));
    expect(personKey('W. Mark', 'Schmitz')).toBe('schmitz|mark');
    expect(personKey('Dean C.', 'Fullerton')).toBe(
      personKey('Dean', 'Fullerton'),
    );
    expect(personKey('Jos van der', 'Hyden')).toBe('hyden|jos');
    expect(personKey('John', 'Elter')).not.toBe(personKey('Jane', 'Elter'));
  });

  it('gives a short form and its full name one key', () => {
    expect(personKey('Steve', 'Shute')).toBe(personKey('Stephen', 'Shute'));
    expect(personKey('Steven', 'Shute')).toBe('shute|stephen');
    expect(personKey('Mr. Bob L.', 'Allen')).toBe(personKey('Robert', 'Allen'));
    expect(personKey('Chris', 'Lee')).not.toBe(personKey('Christopher', 'Lee'));
    expect(personKey('Steve', 'Shute')).not.toBe(personKey('Steve', 'Shuter'));
  });
});

describe('looksLikePersonName', () => {
  it('spots a company record that is really a person', () => {
    expect(looksLikePersonName('David Neumann')).toBe(true);
    expect(looksLikePersonName('Mark A. Sperry')).toBe(true);
    expect(looksLikePersonName('Edison Development Corporation')).toBe(false);
    expect(looksLikePersonName('Southern California Gas Company')).toBe(false);
    expect(looksLikePersonName('Silicon Valley Bank')).toBe(false);
    expect(looksLikePersonName('GEMG')).toBe(false);
  });
});

describe('clusterByKey', () => {
  it('groups equal and nearly equal keys and drops singletons', () => {
    const rows = [
      'GE Fuel Cell Systems, L.L.C',
      'GE FUEL CELL SYSTEMS, LLC',
      'Antaeus Enterprises, Inc',
      'Anteaus Enterprises, Inc.',
      'Edison Development Corporation',
      'SILICON VALLEY BANK',
      'SILICON VALLEY BANK',
    ].map((name, i) => ({ id: String(i), name, key: companyKey(name) }));
    const clusters = clusterByKey(rows).map((c) => c.map((r) => r.name));
    expect(clusters).toHaveLength(3);
    expect(clusters.flat()).not.toContain('Edison Development Corporation');
  });
});
