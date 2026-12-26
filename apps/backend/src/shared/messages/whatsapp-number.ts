/**
 * The number as WhatsApp needs it: digits that start with the country code.
 * Null if it can't be a mobile number, or if its country isn't clear. The form
 * for a new ticket applies the same rule.
 */
export function toWhatsappNumber(phone: string | null): string | null {
  const digits = (phone ?? '').replace(/\D/g, '');

  // Without a + it is a number as people in Indonesia write their own.
  const number = phone?.trim().startsWith('+')
    ? digits.replace(/^620/, '62')
    : digits.replace(/^(62|0)?(?=8)/, '62');

  // In Indonesia only mobile numbers have an 8 there. Elsewhere it isn't clear.
  const isPossible = number.startsWith('62')
    ? number.startsWith('628')
    : phone?.trim().startsWith('+') === true;

  return isPossible && /^[1-9]\d{9,14}$/.test(number) ? number : null;
}
