import { describe, expect, it } from 'vitest';

import {
  companiesAtDomain,
  hostOf,
  senderDomain,
} from 'src/utils/sender-domain.util';

describe('sender domain matching', () => {
  it('reads the host out of a stored address and the domain out of a From header', () => {
    expect(hostOf('https://www.Acme.com/about')).toBe('acme.com');
    expect(hostOf('acme.com')).toBe('acme.com');
    expect(hostOf('not a url')).toBe('');
    expect(senderDomain('Jane Doe <jane@Acme.com>')).toBe('acme.com');
    expect(senderDomain('unknown sender')).toBe('');
  });

  it('matches a company only when the host is exactly the sender domain', () => {
    const companies = [
      { id: 'a', domainName: { primaryLinkUrl: 'https://acme.com' } },
      { id: 'b', domainName: { primaryLinkUrl: 'https://notacme.com' } },
      { id: 'c', domainName: { primaryLinkUrl: 'acme.com.evil.example' } },
      { id: 'd', domainName: null },
    ];
    expect(companiesAtDomain(companies, 'acme.com').map((c) => c.id)).toEqual([
      'a',
    ]);
    expect(companiesAtDomain(companies, '')).toEqual([]);
  });
});
