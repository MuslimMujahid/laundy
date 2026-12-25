import { useEffect, useState } from "react";

/** Null without a token, or with an empty one. */
const readToken = () =>
  new URLSearchParams(window.location.hash.slice(1)).get("token") || null;

/**
 * The token of the password link that this page was opened with, or null. Is
 * undefined until the browser has read it.
 *
 * It is taken out of the address bar at once, where the next person at a shared
 * computer could find it.
 */
export function usePasswordLinkToken(): string | null | undefined {
  const [token, setToken] = useState<string | null>();

  useEffect(() => {
    function takeToken() {
      const found = readToken();

      if (found) {
        window.history.replaceState(
          window.history.state,
          "",
          window.location.pathname,
        );
      }

      setToken((current) => found ?? current ?? null);
    }

    takeToken();

    // Opening another link in the same tab only changes this part.
    window.addEventListener("hashchange", takeToken);

    return () => window.removeEventListener("hashchange", takeToken);
  }, []);

  return token;
}
