import ts from "typescript";
import { describe, expect, it } from "vitest";
import { indonesian } from "./indonesian";

const sources = import.meta.glob<string>(
  [
    "/src/**/*.{ts,tsx}",
    "!/src/**/*.spec.*",
    "!/src/**/*.gen.ts",
    "!/src/lib/i18n/*",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** Printed for customers, who get Indonesian whatever the staff chose. */
const CUSTOMER_PAPERS =
  /\/nota\/(nota|bag-paper|courier-slip|pickup-slip|address-slip|paper-parts)\.tsx$/;

/** Attributes that someone sees, or hears from a screen reader. */
const TEXT_ATTRIBUTES = new Set([
  "alt",
  "aria-description",
  "aria-label",
  "description",
  "label",
  "legend",
  "message",
  "placeholder",
  "title",
]);

/** The same in both languages. */
const SAME = new Set(["Laundy", "WhatsApp", "QRIS", "Rp", "kg", "+62"]);
const HAS_WORD = /[a-z]{2}/i;

function visit(node: ts.Node, check: (node: ts.Node) => void): void {
  check(node);
  node.forEachChild((child) => visit(child, check));
}

const parse = (path: string, source: string) =>
  ts.createSourceFile(
    path,
    source,
    ts.ScriptTarget.Latest,
    true,
    path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );

/** Text that a component shows without `t`. */
function findUntranslated(path: string, source: string): string[] {
  const found: string[] = [];

  const add = (text: string) => {
    if (HAS_WORD.test(text) && !SAME.has(text.trim())) {
      found.push(`${path}: ${text.trim()}`);
    }
  };

  visit(parse(path, source), (node) => {
    if (ts.isJsxText(node)) {
      add(node.text);
    } else if (
      ts.isJsxAttribute(node) &&
      TEXT_ATTRIBUTES.has(node.name.getText())
    ) {
      const value = node.initializer;

      if (value && ts.isStringLiteral(value)) {
        add(value.text);
      } else if (value && ts.isJsxExpression(value)) {
        addShown(value.expression);
      }
    } else if (ts.isJsxExpression(node) && !ts.isJsxAttribute(node.parent)) {
      addShown(node.expression);
    }
  });

  // What an expression can show: `a`, `x ? "a" : "b"`, `x && "a"`, `x ?? "a"`.
  function addShown(node: ts.Expression | undefined): void {
    if (!node) {
      return;
    }

    if (ts.isStringLiteralLike(node)) {
      add(node.text);
    } else if (ts.isTemplateExpression(node)) {
      add(node.head.text);
      node.templateSpans.forEach((span) => add(span.literal.text));
    } else if (ts.isParenthesizedExpression(node)) {
      addShown(node.expression);
    } else if (ts.isConditionalExpression(node)) {
      addShown(node.whenTrue);
      addShown(node.whenFalse);
    } else if (ts.isBinaryExpression(node)) {
      addShown(node.right);
    }
  }

  return found;
}

const partsOf = (text: string) =>
  [...text.matchAll(/\{\w+\}/g)].map(([part]) => part).sort();

describe("the texts of the app", () => {
  it("are all shown through t", () => {
    const untranslated = Object.entries(sources)
      .filter(([path]) => !CUSTOMER_PAPERS.test(path))
      .flatMap(([path, source]) => findUntranslated(path, source));

    expect(Object.keys(sources).length).toBeGreaterThan(100);
    expect(untranslated).toEqual([]);
  });

  it("notices a text that isn't", () => {
    expect(
      findUntranslated(
        "/a.tsx",
        'const a = <p title="One word" id="none">Two {b ? "three" : t("four")}</p>;',
      ),
    ).toEqual(["/a.tsx: One word", "/a.tsx: Two", "/a.tsx: three"]);
  });

  it("are all in use", () => {
    const used = new Set<string>();

    for (const [path, source] of Object.entries(sources)) {
      visit(parse(path, source), (node) => {
        if (ts.isStringLiteralLike(node)) {
          used.add(node.text);
        }
      });
    }

    expect(Object.keys(indonesian).filter((text) => !used.has(text))).toEqual(
      [],
    );
  });

  it.each(Object.entries(indonesian))("keep the parts of %j", (en, id) => {
    expect(partsOf(id)).toEqual(partsOf(en));
    expect(id.trim()).toBe(id);
    expect(id).not.toBe("");
  });
});
