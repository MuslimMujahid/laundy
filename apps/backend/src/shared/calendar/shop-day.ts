/** What an instant is on the shop's calendar, such as "2026-12-26". */
export function dayAt(instant: Date, timeZone: string): string {
  // Sweden writes a day as 2026-12-26.
  return new Intl.DateTimeFormat('sv-SE', { timeZone }).format(instant);
}
