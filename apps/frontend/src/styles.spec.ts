import { expect, it } from "vitest";
import globals from "./styles/globals.css?raw";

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

function luminance(name: string): number {
  const hex = new RegExp(`--${name}: #([0-9a-f]{6});`).exec(globals)?.[1];

  if (hex === undefined) {
    throw new Error(`No colour ${name} in globals.css`);
  }

  const [red = 0, green = 0, blue = 0] = [0, 2, 4]
    .map((start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255)
    .map((value) =>
      value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
    );

  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(one: string, other: string): number {
  const [dark = 0, light = 0] = [luminance(one), luminance(other)].sort(
    (a, b) => a - b,
  );

  return (light + 0.05) / (dark + 0.05);
}

// The colours are soft, and the counter may be bright. WCAG AA asks for 4.5.
it.each([
  ["foreground", ["background", "card", "tag", "tag-open", "destructive-soft"]],
  ["muted-foreground", ["background", "card", "accent", "tag-open", "border"]],
  ["primary", ["background", "card"]],
  ["primary-foreground", ["primary", "primary-light"]],
  ["on-primary-soft", ["primary"]],
  ["destructive", ["background", "card", "accent", "tag-open"]],
  ["destructive", ["destructive-soft"]],
  ["success", ["card", "accent", "tag-open", "success-soft"]],
])("021 A2: keeps %s text readable on %j", (text, surfaces) => {
  for (const surface of surfaces) {
    expect(contrast(text, surface), surface).toBeGreaterThanOrEqual(4.5);
  }
});

it("021 A2: keeps the edge of a field visible", () => {
  expect(contrast("input", "card")).toBeGreaterThanOrEqual(3);
  expect(contrast("input", "background")).toBeGreaterThanOrEqual(3);
});
