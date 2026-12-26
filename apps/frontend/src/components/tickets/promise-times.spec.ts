import { describe, expect, it } from "vitest";
import { getPromiseTimes, parseClockTime } from "./promise-times";

const at = (instant: string) =>
  getPromiseTimes("Asia/Jakarta", Date.parse(instant));

describe("getPromiseTimes", () => {
  it("offers the shop's usual times, by the name of their day", () => {
    // Saturday 26 December 2026, 14:00 in Jakarta.
    expect(at("2026-12-26T07:00:00Z")).toEqual([
      { value: "2026-12-26T20:00", label: "Today 20:00" },
      { value: "2026-12-27T12:00", label: "Tomorrow 12:00" },
      { value: "2026-12-27T17:00", label: "Tomorrow 17:00" },
      { value: "2026-12-28T17:00", label: "Monday 17:00" },
    ]);
  });

  it.each([
    ["2026-12-26T12:59:59Z", "Today 20:00"],
    ["2026-12-26T13:00:00Z", "Tomorrow 12:00"],
  ])(
    "offers no time that has passed: at %s it starts with %s",
    (now, first) => {
      expect(at(now)[0]?.label).toBe(first);
    },
  );

  it("goes by the shop's day, also when it is still yesterday in UTC", () => {
    expect(at("2026-12-26T17:30:00Z")[0]).toEqual({
      value: "2026-12-27T20:00",
      label: "Today 20:00",
    });
  });
});

describe("parseClockTime", () => {
  it.each([
    ["14:30", "14:30"],
    [" 9:05 ", "09:05"],
    ["9.30", "09:30"],
    ["0930", "09:30"],
    ["24:00", null],
    ["12:60", null],
    ["9", null],
    ["2 pm", null],
    ["", null],
  ])("reads %j as %j", (text, expected) => {
    expect(parseClockTime(text)).toBe(expected);
  });
});
