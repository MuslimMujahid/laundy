import { expect, it } from "vitest";

const sources = import.meta.glob<string>("./**/*.tsx", {
  query: "?raw",
  import: "default",
  eager: true,
});

// In Tailwind 4, `outline-none` also hides the outline that `outline-2` draws,
// so the keyboard focus can't be seen any more. No other test would notice.
it("never hides the outline that shows the keyboard focus", () => {
  const classNames = Object.values(sources).flatMap(
    (source) =>
      source.match(/["`][^"`\n]*focus-visible:outline-2[^"`\n]*["`]/g) ?? [],
  );

  expect(classNames.length).toBeGreaterThan(10);

  expect(classNames.filter((names) => /\boutline-none\b/.test(names))).toEqual(
    [],
  );
});
