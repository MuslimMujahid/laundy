import { onlineManager } from "@tanstack/react-query";
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ShopDetails } from "@/lib/services/api/shop-details/shop-details.api";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { showLanguage } from "@/lib/i18n";
import { createFakeApi, ok } from "@/lib/testing/fake-api";
import { promoOf } from "@/lib/testing/promos";
import { button, press, renderPage } from "@/lib/testing/render-page";
import { settle } from "@/lib/testing/settle";
import { stopClock } from "@/lib/testing/ticket-page";
import {
  BOTH_PAPERS,
  PaperButton,
  usePaperPrint,
  type PaperKind,
} from "./print-papers";

const TICKET = "GET /tickets/by-reference/W-0017";
const DETAILS = "GET /shop-details";

const noDetails: ShopDetails = {
  version: 0,
  address: null,
  phone: null,
  terms: null,
  setAt: null,
  staffName: null,
};

const details: ShopDetails = {
  version: 2,
  address: "Jl. Melati No. 5\nSleman",
  phone: "WA 0812 0000 0099",
  terms: "Ambil dalam 30 hari.\n\nKlaim dalam 24 jam.",
  setAt: "2026-12-25T06:00:00.000Z",
  staffName: "Ratna",
};

const line = {
  serviceId: "service",
  progress: "ready",
  revision: 3,
  completedAt: "2026-12-25T07:12:00.000Z",
} as const;

const ticket: Ticket = {
  id: "ticket-1",
  reference: "W-0017",
  customerName: "Ibu Sari",
  customerPhone: "0812 3456 7890",
  intakeAt: "2026-12-24T02:10:00.000Z",
  promisedAt: "2026-12-26T10:00:00.000Z",
  timeZone: "Asia/Jakarta",
  totalIdr: 49_500,
  status: "ready",
  readyAt: "2026-12-25T07:12:00.000Z",
  revision: 1,
  lines: [
    {
      ...line,
      id: "wash",
      label: "Cuci Setrika",
      unit: "kg",
      quantity: 350,
      unitPriceIdr: 7000,
      amountIdr: 24_500,
    },
    {
      ...line,
      id: "bed",
      label: "Bed Cover",
      unit: "piece",
      quantity: 1,
      unitPriceIdr: 25_000,
      amountIdr: 25_000,
    },
  ],
  changes: [],
  payment: null,
  collection: null,
  holds: [],
  corrections: [],
  discount: null,
  delivery: null,
  fee: null,
  pickup: null,
  deliveryChanges: [],
  trips: [],
  outAt: null,
  cancellation: null,
  recovery: null,
  checks: [],
  messages: [],
};

const payment: NonNullable<Ticket["payment"]> = {
  actionId: "payment",
  amountIdr: 49_500,
  method: "qris",
  hasPhoto: true,
  missingPhotoReason: null,
  staffName: "Ada",
  recordedAt: "2026-12-25T07:20:00.000Z",
};

const api = createFakeApi();
const print = vi.fn();

stopClock();

beforeEach(() => {
  print.mockReset();
  document.title = "Ticket · Laundy";
  api.on[DETAILS] = ok(noDetails);
  vi.stubGlobal("print", print);
});

afterEach(() => {
  vi.unstubAllGlobals();
  showLanguage("en");
  act(() => onlineManager.setOnline(true));
});

type DeskProps = { shown: Ticket; papers: PaperKind[] };

/** A page with the button. It got the ticket a while ago. */
function Desk({ shown, papers }: DeskProps) {
  const print = usePaperPrint({ ticket: shown, shopName: "Melati" });

  return (
    <>
      <PaperButton print={print} papers={papers}>
        Print
      </PaperButton>
      <p>{print.failure}</p>
      {print.sheet}
    </>
  );
}

const show = (shown = ticket, papers: PaperKind[] = ["nota"]) =>
  renderPage(() => <Desk shown={shown} papers={papers} />);

/** Prints a ticket that the server has as given. */
async function printNota(
  changes: Partial<Ticket> = {},
  papers: PaperKind[] = ["nota"],
) {
  api.on[TICKET] = ok({ ...ticket, ...changes });
  await show(ticket, papers);
  await press("Print");
}

const nota = () => screen.queryByRole("article", { name: "Nota W-0017" });

/** The nota, piece by piece. */
const lines = () =>
  [...(nota()?.querySelectorAll("p, dl > div") ?? [])].map(({ children }) =>
    [...children].map(({ textContent }) => textContent).join(" | "),
  );

const text = () => nota()?.textContent ?? "";

const printButton = () => screen.queryByRole("button", { name: "Print" });
const NOT_CONFIRMED = /^Nothing was printed, because the server didn't confirm/;

describe("a nota", () => {
  beforeEach(() => showLanguage("id"));

  it("018 A1: says what was taken in and what it costs", async () => {
    await printNota();

    expect(lines().filter(Boolean)).toEqual([
      "Nama | Ibu Sari",
      "Diterima | 24 Des 2026 09.10",
      "Selesai | 26 Des 2026 17.00",
      "3,5 kg × Rp7.000 | Rp24.500",
      "1 pcs × Rp25.000 | Rp25.000",
      "Total | Rp49.500",
    ]);

    expect(text()).toContain("Melati");
    expect(text()).toContain("Cuci Setrika");
    expect(text()).toContain("BELUM LUNASper 25 Des 2026 14.30");
    expect(text()).toContain("Mohon bawa nota ini");
    expect(text()).not.toMatch(/(?<!BELUM )LUNAS/);
  });

  it("018 A2: says that it is paid, and how", async () => {
    await printNota({ payment });
    expect(text()).toContain("LUNASQRIS, 25 Des 2026 14.20");
    expect(text()).not.toContain("BELUM");
  });

  it("018 A3: doesn't guess how it was paid", async () => {
    await printNota({ payment: { ...payment, method: null } });
    expect(text()).toContain("LUNAS25 Des 2026 14.20");
  });

  it("018 A4: says when it was handed over", async () => {
    await printNota({
      payment,
      collection: {
        actionId: "collection",
        staffName: "Ada",
        collectedAt: "2026-12-25T07:25:00.000Z",
      },
    });

    expect(lines()).toContain("Diambil | 25 Des 2026 14.25");
    expect(text()).not.toContain("Mohon bawa");
  });

  it("024 A14: has the discount between the services and the total", async () => {
    await printNota({
      totalIdr: 44_550,
      discount: { amountIdr: 4950, promo: promoOf({ percent: 10 }) },
    });

    expect(lines().filter(Boolean).slice(-3)).toEqual([
      "1 pcs × Rp25.000 | Rp25.000",
      "Diskon Promo Januari | -Rp4.950",
      "Total | Rp44.550",
    ]);
  });

  it("018 A5: keeps what others shouldn't read to itself", async () => {
    await printNota({
      holds: [
        {
          actionId: "hold",
          kind: "dispute",
          reason: "A stain",
          staffName: "Ada",
          openedAt: "2026-12-25T07:15:00.000Z",
          resolution: null,
        },
      ],
    });

    expect(document.body.textContent).not.toMatch(/0812|stain/);
  });
});

const bagPaper = () =>
  screen.queryByRole("article", { name: "Untuk tas cucian W-0017" });

const bagText = () => bagPaper()?.textContent ?? "";

describe("the paper for the bag", () => {
  beforeEach(() => showLanguage("id"));

  it("020 A20: says whose it is, when it is due and what to ask for", async () => {
    await printNota({}, ["bag"]);

    expect(bagText()).toMatch(
      /^UNTUK TAS CUCIANW-0017Ibu SariSelesai Sab, 26 Des 17.00/,
    );

    expect(bagText()).toContain("3,5 kg × Rp7.000Rp24.500");
    expect(bagText()).toContain("TotalRp49.500");
    expect(bagText()).toMatch(/BELUM LUNASTagih Rp49\.500$/);
    expect(nota()).toBeNull();
  });

  it("020 A20: asks for nothing once it is paid", async () => {
    await printNota({ payment }, ["bag"]);
    expect(bagText()).toMatch(/LUNAS$/);
    expect(bagText()).not.toMatch(/BELUM|Tagih/);
  });

  it("020 A21: stands where others can read it, so it has no number or terms", async () => {
    api.on[DETAILS] = ok(details);
    await printNota({}, ["bag"]);
    expect(bagText()).toContain("Ibu Sari");
    expect(document.body.textContent).not.toMatch(/0812|Ambil dalam|Melati/);
  });

  it("020 A22: comes out with the nota, in one print window", async () => {
    await printNota({ payment }, BOTH_PAPERS);
    expect(print).toHaveBeenCalledTimes(1);
    expect(text()).toContain("LUNAS");
    expect(bagText()).toContain("LUNAS");
  });
});

const DELIVERY = {
  delivery: {
    address: "Jl. Kenanga 12, RT 03",
    note: "Pagar hijau",
    deliverAt: "2026-12-26T13:00:00.000Z",
  },
  fee: { id: "far", name: "Jauh", amountIdr: 10_000 },
  totalIdr: 59_500,
};

describe("025 D18: the papers of an order that is brought", () => {
  beforeEach(() => showLanguage("id"));

  const slip = () =>
    screen.queryByRole("article", { name: "Pengantaran W-0017" })
      ?.textContent ?? "";

  it("has the fee and the time on the nota, but no address", async () => {
    await printNota(DELIVERY);
    expect(lines()).toContain("Diantar | 26 Des 2026 20.00");

    expect(lines().filter(Boolean).slice(-2)).toEqual([
      "Antar Jauh | Rp10.000",
      "Total | Rp59.500",
    ]);

    expect(text()).toContain("Cucian akan kami antar");
    expect(text()).not.toMatch(/Mohon bawa nota/);
    expect(document.body.textContent).not.toMatch(/Kenanga|Pagar|0812/);
  });

  it.each([
    ["026: only fetched", { delivery: null }, "Jemput Jauh | Rp10.000"],
    ["026: fetched and brought back", {}, "Antar jemput Jauh | Rp10.000"],
  ])("%s, it names what the fee is for", async (_, changes, fee) => {
    await printNota({
      ...DELIVERY,
      ...changes,
      pickup: { reference: "J-0001" },
    });

    expect(lines()).toContain(fee);
    // It is off the bag by now.
    expect(text()).not.toContain("J-0001");
  });

  it("says on the bag that it leaves the shop, without where to", async () => {
    await printNota(DELIVERY, ["bag"]);
    expect(bagText()).toContain("ANTARSab, 26 Des 20.00");
    expect(document.body.textContent).not.toMatch(/Kenanga|Pagar|0812/);
  });

  it("gives the courier what they need, and nothing about the order", async () => {
    await printNota({ ...DELIVERY, payment }, ["courier"]);

    expect(slip()).toBe(
      "MelatiPengantaranW-0017Ibu Sari0812 3456 7890Jl. Kenanga 12, RT 03Pagar hijauDiantar Sab, 26 Des 20.00Sudah lunas di toko. Jangan menagih.",
    );
  });

  it("doesn't tell the courier that it is paid before it is", async () => {
    await printNota(DELIVERY, ["courier"]);
    expect(slip()).toContain("Kenanga");
    expect(slip()).not.toMatch(/lunas|Rp/i);
  });
});

describe("028 A9: in English", () => {
  it("has the nota with everything on it", async () => {
    api.on[DETAILS] = ok(details);

    await printNota({
      ...DELIVERY,
      discount: { amountIdr: 4950, promo: promoOf({ percent: 10 }) },
      totalIdr: 54_550,
    });

    expect(lines().filter(Boolean)).toEqual([
      "Name | Ibu Sari",
      "Taken in | 24 Dec 2026 09:10",
      "Ready by | 26 Dec 2026 17:00",
      "Delivery | 26 Dec 2026 20:00",
      "3.5 kg × Rp7,000 | Rp24,500",
      "1 piece × Rp25,000 | Rp25,000",
      "Discount Promo Januari | -Rp4,950",
      "Delivery Jauh | Rp10,000",
      "Total | Rp54,550",
    ]);

    expect(text()).toContain("Tel. WA 0812 0000 0099Laundry ticket");
    expect(text()).toContain("NOT PAIDas of 25 Dec 2026 14:30");
    // What the owner typed stays as it is.
    expect(text()).toContain("TermsAmbil dalam 30 hari.");
    expect(text()).toContain("We will bring your laundry to you.Thank you!");
  });

  it("has a nota to collect with, and one that was handed over", async () => {
    await printNota();
    expect(text()).toContain("Please bring this ticket when you collect");
    cleanup();

    await printNota({
      payment: { ...payment, method: "cash" },
      collection: {
        actionId: "collection",
        staffName: "Ada",
        collectedAt: "2026-12-25T07:25:00.000Z",
      },
    });

    expect(lines()).toContain("Picked up | 25 Dec 2026 14:25");
    expect(text()).toContain("PAIDCash, 25 Dec 2026 14:20");
    expect(text()).not.toContain("NOT PAID");
  });

  it("has the paper for the bag", async () => {
    await printNota(DELIVERY, ["bag"]);

    const bag = screen.getByRole("article", {
      name: "For the laundry bag W-0017",
    });

    expect(bag.textContent).toMatch(
      /^FOR THE LAUNDRY BAGW-0017Ibu SariReady by Sat 26 Dec 17:00DELIVERSat 26 Dec 20:00/,
    );

    expect(bag.textContent).toMatch(/NOT PAIDAsk for Rp59,500$/);
  });

  it("has the slip of the courier", async () => {
    await printNota({ ...DELIVERY, payment }, ["courier"]);

    expect(
      screen.getByRole("article", { name: "Delivery slip W-0017" }).textContent,
    ).toBe(
      "MelatiDelivery slipW-0017Ibu Sari0812 3456 7890Jl. Kenanga 12, RT 03Pagar hijauDelivery Sat 26 Dec 20:00Already paid at the shop. Don't ask for money.",
    );
  });
});

describe("printing", () => {
  it("018 A9: opens the print window with the nota, once for a double click", async () => {
    api.on[TICKET] = ok(ticket);

    const titles: string[] = [];

    print.mockImplementation(() => {
      expect(nota()).not.toBeNull();
      titles.push(document.title);
    });

    await show();
    expect(nota()).toBeNull();
    fireEvent.click(button("Print"), { detail: 1 });
    fireEvent.click(button("Print"), { detail: 2 });
    await settle();
    // Browsers suggest it as the name of a PDF.
    expect(titles).toEqual(["Nota W-0017"]);

    act(() => void window.dispatchEvent(new Event("afterprint")));
    expect(nota()).toBeNull();
    expect(document.title).toBe("Ticket · Laundy");
    expect(printButton()?.ariaDisabled).not.toBe("true");
  });

  it("018 A14: asks the server first, so it has a colleague's payment", async () => {
    await printNota({ payment });
    expect(text()).toContain("PAIDQRIS");
    expect(text()).not.toContain("NOT PAID");
    expect(print).toHaveBeenCalledTimes(1);

    api.on[TICKET] = ok(ticket);
    await press("Print");
    expect(text()).toContain("NOT PAID");
    expect(print).toHaveBeenCalledTimes(2);
  });

  it("018 A7: isn't possible while disconnected", async () => {
    api.on[TICKET] = ok(ticket);
    await show();
    act(() => onlineManager.setOnline(false));
    expect(printButton()?.ariaDisabled).toBe("true");
    await press("Print");
    expect(print).not.toHaveBeenCalled();
  });

  it.each([
    ["018 A7: the ticket", TICKET, ok(ticket)],
    ["019 A15: what it says about the shop", DETAILS, ok(details)],
  ])(
    "%s has to be confirmed, or nothing is printed",
    async (_, key, answer) => {
      api.on[TICKET] = ok(ticket);
      api.on[key] = "no reply";
      await show();
      await press("Print");
      screen.getByText(NOT_CONFIRMED);
      expect(nota()).toBeNull();
      expect(print).not.toHaveBeenCalled();

      api.on[key] = answer;
      await press("Print");
      expect(screen.queryByText(NOT_CONFIRMED)).toBeNull();
      expect(print).toHaveBeenCalledTimes(1);
    },
  );

  it("018 A8: stops when staff have gone on to something else", async () => {
    let answer: (reply: ReturnType<typeof ok>) => void = () => undefined;

    api.on[TICKET] = () =>
      new Promise((resolve) => {
        answer = resolve;
      });

    await show();
    await press("Print");
    expect(printButton()?.ariaDisabled).toBe("true");
    cleanup();
    answer(ok(ticket));
    await settle();
    expect(print).not.toHaveBeenCalled();
  });
});

describe("018 A6: a ticket without a nota", () => {
  const CANCELLED = {
    cancellation: {
      actionId: "a",
      reason: "Changed their mind",
      refundMethod: null,
      staffName: "Rina",
      cancelledAt: "2026-12-25T07:12:00.000Z",
    },
  };

  const UNCHECKED = {
    recovery: {
      recordsUntil: "2026-12-25T07:12:00.000Z",
      startedAt: "2026-12-25T07:20:00.000Z",
    },
  };

  it.each([
    ["was cancelled", CANCELLED],
    ["has to be checked", UNCHECKED],
  ])("has no button when it %s", async (_, change) => {
    await show({ ...ticket, ...change });
    expect(printButton()).toBeNull();
  });

  it.each([
    ["was cancelled", CANCELLED, /This order was cancelled/],
    ["has to be checked", UNCHECKED, /an owner has to check it first/],
  ])("says so when it %s a moment ago", async (_, change, reason) => {
    await printNota(change);
    screen.getByText(reason);
    expect(nota()).toBeNull();
    expect(print).not.toHaveBeenCalled();
  });
});

describe("what a nota says about the shop", () => {
  beforeEach(() => showLanguage("id"));

  it("019 A14: is above and below the order, as the owner wrote it", async () => {
    api.on[DETAILS] = ok(details);
    await printNota();

    expect(text()).toMatch(
      /^MelatiJl\. Melati No\. 5\nSlemanTelp\. WA 0812 0000 0099Nota laundry/,
    );

    expect(text()).toContain(
      "KetentuanAmbil dalam 30 hari.\n\nKlaim dalam 24 jam.Mohon bawa",
    );

    expect(screen.getByText(/^Jl\. Melati/).className).toContain(
      "whitespace-pre-line",
    );
  });

  it("leaves out what isn't filled in", async () => {
    api.on[DETAILS] = ok({ ...details, phone: null, terms: null });
    await printNota();
    expect(text()).toContain("Sleman");
    expect(text()).not.toMatch(/Telp|Ketentuan/);
  });
});
