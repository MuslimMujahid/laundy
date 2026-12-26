import { describe, expect, it } from "vitest";
import { elapsedBetween } from "./moment";

const MINUTE_MS = 60_000;
const from = { wall: 1_000_000_000, uptime: 5000 };

const after = (wallMs: number, uptimeMs: number) =>
  elapsedBetween(from, {
    wall: from.wall + wallMs,
    uptime: from.uptime + uptimeMs,
  });

describe("elapsedBetween", () => {
  it.each([
    ["both clocks ran", 3 * MINUTE_MS, 3 * MINUTE_MS, 3 * MINUTE_MS],
    ["the device slept", 60 * MINUTE_MS, MINUTE_MS, 60 * MINUTE_MS],
    ["a clock was corrected a little", -20, 0, 0],
    ["the clock was set back", -60 * MINUTE_MS, MINUTE_MS, Infinity],
    ["the other moment was read earlier", -60 * MINUTE_MS, -5000, 0],
    [
      "the clock was set back by less than went by",
      10 * MINUTE_MS,
      15 * MINUTE_MS,
      Infinity,
    ],
  ])("counts the time when %s", (_, wallMs, uptimeMs, expected) => {
    expect(after(wallMs, uptimeMs)).toBe(expected);
  });
});
