import { type ExtractionProvider, type Proposal } from 'src/extraction/types';

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  five: 5,
  seven: 7,
  ten: 10,
  fourteen: 14,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  forty: 40,
  'forty-five': 45,
  sixty: 60,
  ninety: 90,
  'one hundred and twenty': 120,
  'one hundred eighty': 180,
};
const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];

const sentenceAround = (text: string, index: number): string => {
  const start = Math.max(
    text.lastIndexOf('.', index - 1) + 1,
    text.lastIndexOf('\n', index - 1) + 1,
  );
  const end = Math.min(
    ...[text.indexOf('.', index), text.indexOf('\n', index)].filter(
      (i) => i >= 0,
    ),
    text.length,
  );
  return text.slice(start, end + 1).trim();
};

/** "1 January 2027", "January 1, 2027" or "2027-01-01" to YYYY-MM-DD; null when it is not a date. */
export const parseDate = (raw: string): string | null => {
  const iso = raw.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = raw.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:day\s+of\s+)?([A-Za-z]+),?\s+(\d{4})\b/,
  );
  const mdy = raw.match(
    /\b([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/,
  );
  const [d, m, y] = dmy
    ? [dmy[1], dmy[2], dmy[3]]
    : mdy
      ? [mdy[2], mdy[1], mdy[3]]
      : [null, null, null];
  if (!d || !m || !y) return null;
  const month = MONTHS.indexOf(m.toLowerCase());
  if (month < 0) return null;
  return `${y}-${String(month + 1).padStart(2, '0')}-${String(Number(d)).padStart(2, '0')}`;
};

const numberFrom = (
  words: string | undefined,
  digits: string | undefined,
): number | null => {
  if (digits) return Number(digits);
  if (words && WORD_NUMBERS[words.trim().toLowerCase()] !== undefined)
    return WORD_NUMBERS[words.trim().toLowerCase()];
  return null;
};

/**
 * No model, no network: a few patterns that catch the clauses standard commercial paper states plainly.
 * Confidence is deliberately modest; the point is a working review loop before any provider is configured.
 */
export const stubProvider: ExtractionProvider = {
  name: 'stub',
  model: 'heuristics-v1',
  extract: async (text) => {
    const proposals: Proposal[] = [];
    const push = (
      field: Proposal['field'],
      value: string | null,
      confidence: number,
      index: number,
    ) => {
      if (value)
        proposals.push({
          field,
          value,
          confidence,
          quote: sentenceAround(text, index),
        });
    };

    const law = text.match(
      /governed by(?:,? and (?:construed|interpreted)(?: and enforced)? (?:in accordance with|under),?)? the (?:internal |substantive )?laws? of (?:the )?(?:(?:State|Commonwealth|Province) of )?([A-Z][A-Za-z]+(?:[ ,&]+(?:and |the |of )?[A-Z][A-Za-z]+)*)/,
    );
    if (law)
      push(
        'governingLaw',
        law[1].trim().replace(/\s+(without|applicable|excluding|and the)$/, ''),
        0.7,
        law.index ?? 0,
      );

    const notice = text.match(
      /(?:([a-z-]+(?: [a-z]+)*)\s*)?\(?(\d+)?\)?\s*days['’]?\s*(?:prior\s+)?(?:advance\s+)?(?:written\s+)?notice/i,
    );
    if (notice)
      push(
        'noticePeriodDays',
        numberFrom(notice[1], notice[2])?.toString() ?? null,
        0.6,
        notice.index ?? 0,
      );

    const renews = text.match(
      /renew(?:s|ing)?\s+automatically|automatically\s+renew|auto-?renew/i,
    );
    const noRenew = text.match(
      /(?:shall|will|does)\s+not\s+(?:automatically\s+)?renew/i,
    );
    if (noRenew) push('autoRenew', 'false', 0.6, noRenew.index ?? 0);
    else if (renews) push('autoRenew', 'true', 0.6, renews.index ?? 0);

    const DATE =
      '((?:\\d{1,2}(?:st|nd|rd|th)?\\s+[A-Za-z]+\\s+\\d{4})|(?:[A-Za-z]+\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4})|\\d{4}-\\d{2}-\\d{2})';
    // Start: "dated as of", "entered into as of", "effective as of", "commences on", "made on", or a bare "dated". Never a date after "until".
    const effective = text.match(
      new RegExp(
        `(?:(?:dated|made|entered into|effective)(?: and entered into)?,? as of|commences? on|takes effect on|effective on|dated|made on)\\s+(?:the\\s+)?${DATE}`,
        'i',
      ),
    );
    if (effective)
      push('effectiveDate', parseDate(effective[1]), 0.5, effective.index ?? 0);
    const end = text.match(
      new RegExp(
        `(?:continue(?:s)? (?:in effect |in force )?(?:until|through)|until|through|expir\\w+ on|terminat\\w+ on|ends? on|end date(?: of| is)?)\\s+(?:the\\s+)?${DATE}`,
        'i',
      ),
    );
    if (end) push('endDate', parseDate(end[1]), 0.5, end.index ?? 0);

    const value = text.match(
      /(?:total (?:contract )?value|contract value|fees?)(?: is| of| are)?\D{0,12}?(GBP|USD|EUR|£|\$|€)\s?([\d,]+(?:\.\d+)?)/i,
    );
    if (value) {
      const currency =
        { '£': 'GBP', $: 'USD', '€': 'EUR' }[value[1]] ??
        value[1].toUpperCase();
      push(
        'value',
        `${currency} ${value[2].replace(/,/g, '')}`,
        0.5,
        value.index ?? 0,
      );
    }

    const party = text.match(
      /between\s+(.+?)\s+\((?:"|“)(?:Customer|Client|Buyer|Licensee|Tenant|Company)(?:"|”)\)/,
    );
    if (party) push('counterpartyName', party[1].trim(), 0.5, party.index ?? 0);

    return proposals;
  },
};
