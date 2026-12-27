import { Fragment, createElement, type ReactNode } from "react";
import { indonesian } from "./indonesian";
import { getLanguage } from "./language";
import { serverMessages } from "./server-messages";

/** Every text of the app, as it is in English. */
export type Text = keyof typeof indonesian;

type PartsOf<T extends string> =
  T extends `${string}{${infer Name}}${infer Rest}`
    ? Name | PartsOf<Rest>
    : never;

type Args<T extends string, Value> = [PartsOf<T>] extends [never]
  ? []
  : [parts: Record<PartsOf<T>, Value>];

/** A text without parts, which is enough for `t(text)`. */
export type PlainText = {
  [T in Text]: [PartsOf<T>] extends [never] ? T : never;
}[Text];

const PART = /\{(\w+)\}/;

const inLanguage = (text: Text): string =>
  getLanguage() === "id" ? indonesian[text] : text;

/**
 * A text in the language of the app. Call it while rendering. What is kept for
 * later, in a constant or in state, is the English text: see `textKey`.
 */
export function t<T extends Text>(
  key: T,
  ...[parts]: Args<T, string | number>
): string {
  const values: Record<string, string | number> = parts ?? {};

  return inLanguage(key)
    .split(PART)
    .map((piece, index) => (index % 2 === 0 ? piece : String(values[piece])))
    .join("");
}

/** The same, for a sentence with elements in it, such as a link. */
export function rich<T extends Text>(
  key: T,
  ...[parts]: Args<T, ReactNode>
): ReactNode {
  const values: Record<string, ReactNode> = parts ?? {};

  return inLanguage(key)
    .split(PART)
    .map((piece, index) =>
      createElement(
        Fragment,
        { key: index },
        index % 2 === 0 ? piece : values[piece],
      ),
    );
}

/** Marks a text that is translated where it is shown, with `t`. */
export const textKey = <T extends PlainText>(key: T): T => key;

/** Whether a message that arrived as any string has an Indonesian version. */
export const hasTranslation = (message: string): boolean =>
  Object.hasOwn(indonesian, message) || Object.hasOwn(serverMessages, message);

/**
 * For messages that arrive as any string, such as those of a form or of the
 * server. One that nobody translated stays as it is.
 */
export function translateMessage(message: string): string {
  if (getLanguage() === "en" || !hasTranslation(message)) {
    return message;
  }

  return Object.hasOwn(indonesian, message)
    ? indonesian[message as Text]
    : (serverMessages[message] ?? message);
}
