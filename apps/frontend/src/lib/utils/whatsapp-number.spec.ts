import { describe, expect, it } from "vitest";
import { toWhatsappNumber } from "./whatsapp-number";

/** The same examples as in the backend, which has the same rule. */
describe("toWhatsappNumber", () => {
  it.each([
    "0812 3456 7890",
    "812-3456-7890",
    "62 812 3456 7890",
    "+62 812-3456-7890",
    "+62 (0)812 3456 7890",
    " +6281234567890 ",
  ])("reads %s as the same Indonesian number", (phone) => {
    expect(toWhatsappNumber(phone)).toBe("6281234567890");
  });

  it.each([
    ["+65 9123 4567", "6591234567"],
    ["+86 138 0013 8000", "8613800138000"],
  ])("keeps the country of %s", (phone, number) => {
    expect(toWhatsappNumber(phone)).toBe(number);
  });

  it.each([
    "",
    "ask her sister",
    "021 555 1234",
    "+62 21 555 1234",
    "0812 345",
    "0812 3456 7890 1234",
    "9123 4567 89",
  ])("gives nothing for %s", (phone) => {
    expect(toWhatsappNumber(phone)).toBeNull();
  });
});
