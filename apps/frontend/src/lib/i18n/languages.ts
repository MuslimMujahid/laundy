export type Language = "en" | "id";

/** Each in its own language, for people who can't read the other one. */
export const LANGUAGES: { value: Language; name: string; short: string }[] = [
  { value: "en", name: "English", short: "EN" },
  { value: "id", name: "Indonesia", short: "ID" },
];

/** Remembers the language of this browser, also for the sign-in page. */
export const LANGUAGE_COOKIE = "laundy_language";

export const isLanguage = (value: unknown): value is Language =>
  LANGUAGES.some((language) => language.value === value);

/**
 * The first language of the browser that Laundy has, from a header such as
 * "id-ID,id;q=0.9,en;q=0.8". Browsers send the one that they prefer first.
 */
export function preferredLanguage(header: string | undefined): Language {
  const wanted = (header ?? "")
    .split(",")
    .map((part) => part.trim().slice(0, 2).toLowerCase());

  return wanted.find(isLanguage) ?? "en";
}
