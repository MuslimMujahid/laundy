import { afterEach, describe, expect, it } from "vitest";
import { toApiError } from "@/lib/services/api/api";
import {
  formatQuantity,
  formatRupiah,
  parseQuantity,
  toQuantityText,
} from "@/lib/utils/pricing";
import { describeDayAndTime, formatShopTime } from "@/lib/utils/shop-time";
import { getLanguage, showLanguage, t, translateMessage } from ".";
import { preferredLanguage } from "./languages";

const ZONE = "Asia/Jakarta";
const NOW = Date.parse("2026-12-28T01:00:00.000Z");
const PROMISE = "2026-12-28T07:00:00.000Z";

afterEach(() => {
  showLanguage("en");
});

describe("the language of a browser that hasn't chosen one", () => {
  it.each([
    ["id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7", "id"],
    ["en-US,en;q=0.9,id;q=0.8", "en"],
    ["ms-MY,ms;q=0.9,id;q=0.8", "id"],
    ["ID", "id"],
    ["nl-NL,nl;q=0.9", "en"],
    ["", "en"],
    [undefined, "en"],
  ])("is taken from %j: %s", (header, language) => {
    expect(preferredLanguage(header)).toBe(language);
  });
});

describe("in Indonesian", () => {
  it("remembers the choice in a cookie, for the server and the sign-in page", () => {
    showLanguage("id");
    expect(getLanguage()).toBe("id");
    expect(document.cookie).toContain("laundy_language=id");
  });

  it("puts the parts in their places", () => {
    showLanguage("id");
    expect(t("{count} pieces", { count: 2 })).toBe("2 pcs");
  });

  it("writes money and quantities the Indonesian way", () => {
    showLanguage("id");
    expect(formatRupiah(54_000)).toBe("Rp54.000");
    expect(formatQuantity(350, "kg")).toBe("3,5 kg");
  });

  it("writes moments the Indonesian way", () => {
    showLanguage("id");
    expect(formatShopTime(PROMISE, ZONE)).toBe("28 Desember 2026, 14.00");
    expect(describeDayAndTime(PROMISE, ZONE, NOW)).toBe("hari ini, 14.00");
  });

  // Someone may change the language while a correction is open.
  it.each(["en", "id"] as const)(
    "reads a weight that was written in %s",
    (language) => {
      showLanguage(language);

      const text = toQuantityText(1_250, "kg");

      showLanguage(language === "en" ? "id" : "en");
      expect(parseQuantity(text, "kg")).toBe(1_250);
    },
  );
});

describe("a message of the server", () => {
  const refusal = (message: string) => ({
    isAxiosError: true,
    message: "Request failed with status code 409",
    response: { data: { error: { code: "REFUSED", message, details: {} } } },
  });

  const KNOWN = "Someone else has signed in since this page was opened";

  it("is translated", () => {
    showLanguage("id");

    expect(toApiError(refusal(KNOWN), "Coba lagi").message).toBe(
      "Orang lain sudah masuk sejak halaman ini dibuka",
    );
  });

  it("makes place for what the page says, when nobody translated it", () => {
    showLanguage("id");

    expect(toApiError(refusal("Something new"), "Coba lagi").message).toBe(
      "Coba lagi",
    );
  });

  it("stays as it is in English", () => {
    expect(toApiError(refusal("Something new"), "Try again").message).toBe(
      "Something new",
    );

    expect(translateMessage(KNOWN)).toBe(KNOWN);
  });
});
