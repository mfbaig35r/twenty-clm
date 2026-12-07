/**
 * Guards on a counterparty name before it is written as a Company. A blank form's "[Dealer]" or "____" is not a
 * party, and a natural person is not a Company: the contract's counterparty relation points at Companies, so a
 * person stays an open proposal for someone to place (the counterparty contact is a different field).
 */
const CORPORATE =
  /\b(inc|incorporated|llc|l\.l\.c|ltd|limited|corp|corporation|co|company|plc|gmbh|ag|sa|s\.a|nv|n\.v|bv|b\.v|lp|l\.p|llp|trust|bank|authority|department|university|association|partners|holdings|group|fund|capital|ventures|enterprises|systems|technologies|industries|international|agency|commission|board|council|institute|foundation|society|secretary|minister|ministry|treasurer|administration|office of|state of|city of|county of)\b\.?/i;
const PERSON_ROLE =
  /\b(employee|executive|officer|director|consultant|individual|optionee|grantee|participant|holder|you|chairman|president|ceo|cfo|chief|manager|advisor|adviser)\b/i;

export const isPlaceholderName = (name: string): boolean => {
  const n = name.trim();
  if (n.length < 3) return true;
  if (/^[\s_.[\]()*-]+$/.test(n)) return true;
  if (/^\[[^\]]*\]$/.test(n)) return true;
  if (
    /_{3,}|\*{3,}|\[\*+\]|\btbd\b|\bto be determined\b|\binsert\b|\bname of\b|^name$|^party$|^counterparty$|^purchaser$|^seller$|^buyer$|^(the )?(optionee|grantee|holder|participant|employee|executive|lessee|lessor|customer|supplier|company|contractor|recipient|agency|investor|lender|borrower|licensee|licensor|landlord|tenant|trustee|guarantor|issuer|vendor|distributor|consultant|sublessee|sublessor|assignee|assignor|bank|agent|client|owner|operator|manufacturer|developer)$/i.test(
      n,
    )
  )
    return true;
  return false;
};

/** A person's name: no corporate marker, two to four capitalised words, or a person-like role. */
export const looksLikePerson = (name: string, role = ''): boolean => {
  const n = name.trim();
  if (CORPORATE.test(n)) return false;
  if (PERSON_ROLE.test(role)) return true;
  const words = n.replace(/,\s*(jr|sr|ii|iii|iv)\.?$/i, '').split(/\s+/);
  return (
    words.length >= 2 &&
    words.length <= 4 &&
    words.every(
      (w) =>
        /^[A-Z][a-z'’-]+\.?$|^[A-Z]\.$|^(van|von|de|der|den|la|le|du|da|di|del)$/i.test(
          w,
        ) || /^[A-Z][A-Z'’-]+$/.test(w),
    )
  );
};

/** May this counterparty name be written as a Company without a person looking? (People are routed to the contact instead.) */
export const counterpartyAutoAcceptable = (
  name: string,
  role = '',
): { ok: true } | { ok: false; reason: string } => {
  if (isPlaceholderName(name)) return { ok: false, reason: 'placeholder' };
  if (looksLikePerson(name, role)) return { ok: false, reason: 'person' };
  return { ok: true };
};
