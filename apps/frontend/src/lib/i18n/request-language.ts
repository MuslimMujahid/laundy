import { createIsomorphicFn } from "@tanstack/react-start";
import { getCookie, getRequestHeader } from "@tanstack/react-start/server";
import {
  LANGUAGE_COOKIE,
  isLanguage,
  preferredLanguage,
  type Language,
} from "./languages";

/**
 * What the server writes this page in. Asked again for every text, because the
 * server works on the pages of several people at the same time.
 */
export const getRequestLanguage = createIsomorphicFn()
  .server((): Language => {
    const chosen = getCookie(LANGUAGE_COOKIE);

    return isLanguage(chosen)
      ? chosen
      : preferredLanguage(getRequestHeader("accept-language"));
  })
  .client((): Language => {
    throw new Error("Only the server reads the language from a request");
  });
