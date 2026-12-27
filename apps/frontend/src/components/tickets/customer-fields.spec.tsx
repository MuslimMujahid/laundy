import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { Customer } from "@/lib/services/api/customers/customers.api";
import { createFakeApi, ok, refused } from "@/lib/testing/fake-api";
import { field, press, renderPage } from "@/lib/testing/render-page";
import { settle } from "@/lib/testing/settle";
import { promise, stopClock } from "@/lib/testing/ticket-page";
import { Intake } from "./intake";

const NAME = "Customer name";
const PHONE = "Phone number (optional)";
const AGREED = "Send WhatsApp messages";
const SEARCH = "POST /customers/search";
const SAVE = "POST /tickets";

const AYU: Customer = {
  name: "Ibu Ayu",
  phone: "0812 3456 7890",
  whatsappUpdates: false,
  lastOrderAt: "2026-12-20T03:00:00.000Z",
  delivery: null,
};

const WAYAN: Customer = {
  name: "Pak Wayan",
  phone: "0857 1111 2222",
  whatsappUpdates: true,
  lastOrderAt: "2026-12-24T03:00:00.000Z",
  delivery: null,
};

const SARI: Customer = {
  name: "Ibu Sari",
  phone: null,
  whatsappUpdates: false,
  lastOrderAt: "2026-12-24T03:00:00.000Z",
  delivery: null,
};

const api = createFakeApi();

stopClock();

beforeEach(() => {
  sessionStorage.clear();

  api.on = {
    "GET /rates/current": ok({
      version: 1,
      promos: [],
      deliveryFees: null,
      services: [
        {
          serviceId: "bed",
          label: "Bed Cover",
          unit: "piece",
          amountIdr: 25_000,
        },
      ],
    }),
    [SEARCH]: ok([AYU, WAYAN]),
    // Shows what was sent without needing a whole ticket.
    [SAVE]: refused(409, "SESSION_CHANGED"),
  };
});

const open = ({ sendsWhatsapp = false } = {}) =>
  renderPage(() => (
    <Intake
      shop={{
        id: "shop-a",
        name: "Shop A",
        timeZone: "Asia/Jakarta",
        operatingMode: "web",
        sendsWhatsapp,
        language: "en",
        offersDelivery: false,
        offersPickup: false,
        hasOpenPickups: false,
      }}
      membershipId="ada"
    />
  ));

/** Types like staff do, and waits until the pause after it is over. */
async function write(label: string, value: string) {
  field(label).focus();
  fireEvent.change(field(label), { target: { value } });
  await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
  await settle();
}

const searches = () =>
  api.sent
    .filter(({ url }) => url === "/customers/search")
    .map(({ query }) => query);

const savedTickets = () => api.sent.filter(({ url }) => url === "/tickets");

const suggestions = () =>
  screen
    .queryAllByRole("option")
    .map(({ textContent }) => textContent?.replace(/\s+/g, " ").trim());

async function choose(name: RegExp) {
  fireEvent.click(screen.getByRole("option", { name }));
  await settle();
}

async function completeAndSave() {
  promise("28 December", "14:00");

  fireEvent.change(screen.getByLabelText(/Bed Cover/), {
    target: { value: "1" },
  });

  fireEvent.click(screen.getByRole("radio", { name: "On collection" }));
  await press("Save and print");
}

const values = () => [field(NAME).value, field(PHONE).value];

const isTicked = () =>
  screen
    .getByRole("checkbox", { name: AGREED })
    .getAttribute("aria-checked") === "true";

describe("a customer who has been here before", () => {
  it("016 A9: is filled in with the keyboard, without saving", async () => {
    await open();
    await write(NAME, "ay");

    expect(api.sent).toEqual([
      { url: "/customers/search", membershipId: "ada", query: "ay" },
    ]);

    expect(suggestions()).toEqual([
      "Ibu Ayu 0812 3456 7890, last here Sunday 20 December, 10:00",
      "Pak Wayan 0857 1111 2222, last here yesterday, 10:00",
    ]);

    // Nothing is chosen until staff do it.
    expect(values()).toEqual(["ay", ""]);

    fireEvent.keyDown(field(NAME), { key: "ArrowDown" });
    await settle();
    fireEvent.keyDown(field(NAME), { key: "Enter" });
    await settle();

    expect(values()).toEqual(["Ibu Ayu", "0812 3456 7890"]);
    expect(suggestions()).toEqual([]);
    expect(savedTickets()).toEqual([]);
    expect(searches()).toEqual(["ay"]);
  });

  it("016 A10: is found by digits, and chosen with the mouse", async () => {
    await open();
    await write(PHONE, "111");
    expect(searches()).toEqual([]);

    await write(PHONE, "1111");
    expect(searches()).toEqual(["1111"]);
    await choose(/Pak Wayan/);
    expect(values()).toEqual(["Pak Wayan", "0857 1111 2222"]);
  });

  it("016 A11: can't be looked up, but the ticket is still sent", async () => {
    api.on[SEARCH] = "no reply";
    await open();
    await write(NAME, "Ibu Ayu");

    const hint = screen.getByText(/can't be looked up right now/);

    expect(field(NAME).getAttribute("aria-describedby")).toBe(hint.id);

    await write(PHONE, "0812 3456 7890");
    await completeAndSave();

    expect(savedTickets()).toMatchObject([
      { customerName: "Ibu Ayu", customerPhone: "0812 3456 7890" },
    ]);
  });

  it("016 A12: can have a new number", async () => {
    await open();
    await write(NAME, "ay");
    await choose(/Ibu Ayu/);
    api.on[SEARCH] = ok([]);
    await write(PHONE, "0899 0000 1111");
    await completeAndSave();

    expect(savedTickets()).toMatchObject([
      { customerName: "Ibu Ayu", customerPhone: "0899 0000 1111" },
    ]);
  });
});

describe("a customer without a phone number", () => {
  beforeEach(() => {
    api.on[SEARCH] = ok([SARI, WAYAN]);
  });

  it("016 A14: is suggested, and leaves the number empty", async () => {
    await open();
    await write(NAME, "sa");

    expect(suggestions()[0]).toBe(
      "Ibu Sari No phone number, last here yesterday, 10:00",
    );

    fireEvent.keyDown(field(NAME), { key: "ArrowDown" });
    await settle();
    fireEvent.keyDown(field(NAME), { key: "Enter" });
    await settle();
    expect(values()).toEqual(["Ibu Sari", ""]);
    await completeAndSave();
    expect(savedTickets()).toMatchObject([{ customerName: "Ibu Sari" }]);
    expect(savedTickets()[0]).not.toHaveProperty("customerPhone");
  });

  it("016 A15: doesn't get the number of whoever was chosen before", async () => {
    await open({ sendsWhatsapp: true });
    await write(NAME, "wa");
    await choose(/Pak Wayan/);
    expect(isTicked()).toBe(true);
    await write(NAME, "sa");
    await choose(/Ibu Sari/);
    expect(values()).toEqual(["Ibu Sari", ""]);
    expect(isTicked()).toBe(false);
  });

  it("016 A16: keeps a number that staff have typed", async () => {
    await open({ sendsWhatsapp: true });
    api.on[SEARCH] = ok([]);
    await write(PHONE, "0899 0000 1111");
    await tick();
    api.on[SEARCH] = ok([SARI]);
    await write(NAME, "sa");
    await choose(/Ibu Sari/);
    expect(values()).toEqual(["Ibu Sari", "0899 0000 1111"]);
    expect(isTicked()).toBe(true);
  });
});

it("keeps what was typed when Escape is pressed again", async () => {
  await open();
  await write(NAME, "ay");

  for (let time = 0; time < 2; time += 1) {
    fireEvent.keyDown(field(NAME), { key: "Escape" });
    await settle();
    expect(suggestions()).toEqual([]);
    expect(field(NAME).value).toBe("ay");
  }
});

describe("WhatsApp messages", () => {
  it("aren't offered while the shop sends none", async () => {
    await open();
    expect(screen.queryByRole("checkbox", { name: AGREED })).toBeNull();
    await write(NAME, "wa");
    await choose(/Pak Wayan/);
    await completeAndSave();
    expect(savedTickets()).toMatchObject([{ whatsappUpdates: false }]);
  });

  it.each([
    ["no number", "", "Enter a mobile number"],
    ["a landline", "021 555 1234", "Enter a mobile number"],
  ])("017 A20: need a mobile number, not %s", async (_, phone, message) => {
    api.on[SEARCH] = ok([]);
    await open({ sendsWhatsapp: true });
    expect(isTicked()).toBe(false);
    await write(NAME, "Ibu Ayu");
    await write(PHONE, phone);
    await tick();
    await completeAndSave();

    const error = screen.getByText(new RegExp(message));

    expect(field(PHONE).getAttribute("aria-invalid")).toBe("true");
    expect(field(PHONE).getAttribute("aria-describedby")).toContain(error.id);
    expect(savedTickets()).toEqual([]);

    // Not sending any is the other way to put it right.
    await tick();
    await press("Save and print");
    expect(savedTickets()).toMatchObject([{ whatsappUpdates: false }]);
  });

  it("017 A21: start with what the customer said last time", async () => {
    await open({ sendsWhatsapp: true });
    await write(NAME, "wa");
    await choose(/Pak Wayan/);
    expect(isTicked()).toBe(true);
    await write(NAME, "ay");
    await choose(/Ibu Ayu/);
    expect(isTicked()).toBe(false);
    await tick();
    await completeAndSave();

    expect(savedTickets()).toMatchObject([
      { customerPhone: "0812 3456 7890", whatsappUpdates: true },
    ]);
  });
});

async function tick() {
  fireEvent.click(screen.getByRole("checkbox", { name: AGREED }));
  await settle();
}
