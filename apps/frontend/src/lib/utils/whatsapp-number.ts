/**
 * The number as WhatsApp needs it: digits that start with the country code.
 * Null if it can't be a mobile number, or if its country isn't clear. The
 * backend applies the same rule, and refuses a ticket that breaks it.
 */
export function toWhatsappNumber(phone: string): string | null {
  const isInternational = phone.trim().startsWith("+");
  const digits = phone.replace(/\D/g, "");

  // Without a + it is a number as people in Indonesia write their own.
  const number = isInternational
    ? digits.replace(/^620/, "62")
    : digits.replace(/^(62|0)?(?=8)/, "62");

  // In Indonesia only mobile numbers have an 8 there. Elsewhere it isn't clear.
  const isPossible = number.startsWith("62")
    ? number.startsWith("628")
    : isInternational;

  return isPossible && /^[1-9]\d{9,14}$/.test(number) ? number : null;
}
