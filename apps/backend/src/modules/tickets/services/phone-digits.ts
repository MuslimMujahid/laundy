import type { TicketSearchQuery } from '../../../database/interfaces';

/**
 * The number's digits, with Indonesia's country code as the 0 used inside the
 * country, so that `+62 812…` and `0812…` are the same. Null without a digit.
 * The migration that added the column applies the same rule.
 */
export function toPhoneDigits(phone: string): string | null {
  return phone.replace(/\D/g, '').replace(/^62/, '0') || null;
}

/** What to look for in saved phone digits, or null if this isn't a number. */
export function toPhoneSearch(query: string): TicketSearchQuery['phone'] {
  const part = query.replace(/\D/g, '');

  if (part.length < 4 || !/^[\d\s+\-.()]+$/.test(query)) {
    return null;
  }

  // A 62 at the start can also come from inside a number, so both are tried.
  return { part, start: part.startsWith('62') ? toPhoneDigits(part) : null };
}
