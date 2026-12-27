import { useSyncExternalStore } from "react";
import { LANGUAGE_COOKIE, isLanguage, type Language } from "./languages";
import { getRequestLanguage } from "./request-language";

const YEAR_SECONDS = 365 * 24 * 60 * 60;
const listeners = new Set<() => void>();

/** Of this page. Never set on the server, which has a page for everyone. */
let shown: Language | null = null;

/** The language that the app is in at this moment. */
export function getLanguage(): Language {
  if (typeof document === "undefined") {
    return getRequestLanguage();
  }

  if (shown === null) {
    // What the server wrote the page in, so that the browser says the same.
    const { lang } = document.documentElement;

    shown = isLanguage(lang) ? lang : "en";
  }

  return shown;
}

/** Changes the page where it is, so what someone was typing stays. */
export function showLanguage(language: Language): void {
  document.cookie = `${LANGUAGE_COOKIE}=${language}; Path=/; Max-Age=${YEAR_SECONDS}; SameSite=Lax`;

  if (language !== getLanguage()) {
    shown = language;
    listeners.forEach((listener) => listener());
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  return () => listeners.delete(listener);
}

/**
 * Renders a component again when the language changes, and everything inside
 * it. Each page needs it once, at the top. Below that, `t` is enough.
 */
export function useLanguage(): Language {
  return useSyncExternalStore(subscribe, getLanguage, getLanguage);
}
