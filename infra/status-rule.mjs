// The demo's contract status rule, pure: given every contract with the parties its documents name, decide which are
// ACTIVE, which have EXPIRED by their own end date, and which were superseded by later paper and are TERMINATED.
//
// Executive agreements and plans are treated as in force unless superseded: a later agreement of the same family for
// the same person (an amended and restated severance agreement), a later separation, transition or retirement
// agreement for that person (which closes their offer letter, severance and amendment letters), or a later version of
// the same plan or policy (director compensation policies, equity plans, award forms). Commercial paper is left as it
// is; the rule only ever says why it changed a status, and it never invents a date.

export const EXECUTIVE_PATTERN =
  /severance|change in control|offer letter|employment|equity incentive|stock purchase|stock option|restricted stock|\brsu\b|\bpsu\b|performance stock|vesting terms|indemnity agreement|indemnification agreement|separation|transition|retirement|director compensation|retention|bonus/i;
const CLOSING_PATTERN = /separation|transition services|retirement agreement/i;
const PLACEHOLDER = /\[[\s_]*\]|\[first name|^participant$|^company$|^executive$|^employee$/i;
const FAMILY_NOISE =
  /\b(second|third|fourth|fifth|first|eleventh|twelfth)\s+|\bamended and restated\b|\(amended and restated\)|\bamendment( letter)?\b|\bamended\b|\brestated\b|^(offer letter|employment agreement|employment offer):.*$/gi;

export const isExecutivePaper = (c) =>
  c.contractType === 'EMPLOYMENT' || EXECUTIVE_PATTERN.test(c.name ?? '');

/** "Second Amended and Restated Executive Severance and Change in Control Agreement" -> "executive severance and change in control agreement". */
export const familyOf = (name) => {
  const flat = (name ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (/^(offer letter|employment agreement|employment offer)\b/.test(flat)) return 'offer letter';
  return flat
    .replace(FAMILY_NOISE, ' ')
    .replace(/change of control/g, 'change in control')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

/** "Stephen Shute", "Steve Shute" and "Mr. Shute" all key to "shute|s"; placeholders key to "form". */
export const personKey = (party) => {
  const p = (party ?? '').replace(/\s+/g, ' ').trim();
  if (!p || PLACEHOLDER.test(p)) return 'form';
  const words = p.replace(/\b(mr|mrs|ms|dr)\.?\s+/gi, '').split(' ').filter(Boolean);
  if (words.length < 2) return 'form';
  return `${words[words.length - 1].toLowerCase().replace(/[^a-z-]/g, '')}|${words[0][0].toLowerCase()}`;
};

/** The people a document names on the other side; a form with only placeholders names nobody. */
const executivesOf = (c) => {
  const keys = [...new Set((c.parties ?? []).filter((p) => !/docusign/i.test(p)).map(personKey))];
  return keys.filter((k) => k !== 'form');
};

/**
 * contracts: [{ id, name, contractType, status, effectiveDate, endDate, parties: string[] }]
 * Returns one decision per contract: { id, name, from, to, reason, supersededBy? }, including the unchanged ones.
 */
export const decideStatuses = (contracts, asOf = new Date().toISOString().slice(0, 10)) => {
  const rows = contracts.map((c) => ({
    ...c,
    family: familyOf(c.name),
    people: executivesOf(c),
    date: (c.effectiveDate ?? '').slice(0, 10),
    exec: isExecutivePaper(c),
  }));
  const later = (a, b) => b.date > a.date || (b.date === a.date && b.name.length > a.name.length);
  return rows.map((c) => {
    const keep = (to, reason, supersededBy) => ({ id: c.id, name: c.name, from: c.status, to, reason, supersededBy });
    if (c.endDate && c.endDate.slice(0, 10) < asOf)
      return keep('EXPIRED', `end date ${c.endDate.slice(0, 10)} has passed`);
    if (!c.exec) return keep(c.status, 'commercial paper, left as it is');
    // A later member of the same family for the same person (or the same form, or the same plan) supersedes.
    const sameFamily = rows.find(
      (o) =>
        o.id !== c.id &&
        o.exec &&
        o.family === c.family &&
        later(c, o) &&
        (c.people.length === 0 || o.people.length === 0
          ? c.people.length === 0 && o.people.length === 0
          : c.people.some((p) => o.people.includes(p))),
    );
    if (sameFamily) return keep('TERMINATED', 'superseded by a later version of the same agreement', sameFamily.name);
    // A later separation, transition or retirement agreement closes the person's employment paper.
    if (!CLOSING_PATTERN.test(c.name) && !/plan|policy|grant|award|vesting|indemnity/i.test(c.name)) {
      const closing = rows.find(
        (o) =>
          o.id !== c.id &&
          CLOSING_PATTERN.test(o.name) &&
          later(c, o) &&
          c.people.some((p) => p !== 'form' && o.people.includes(p)),
      );
      if (closing) return keep('TERMINATED', 'the executive later left under a separation agreement', closing.name);
    }
    return keep('ACTIVE', 'executive agreement or plan, in force unless superseded');
  });
};
