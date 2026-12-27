import { onlineManager } from "@tanstack/react-query";
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ShopDetails } from "@/lib/services/api/shop-details/shop-details.api";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { createFakeApi, ok } from "@/lib/testing/fake-api";
import { button, press, renderPage } from "@/lib/testing/render-page";
import { settle } from "@/lib/testing/settle";
import { stopClock } from "@/lib/testing/ticket-page";
import { NotaButton, useNotaPrint } from "./print-nota";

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
  act(() => onlineManager.setOnline(true));
});

/** A page with the button. It got the ticket a while ago. */
function Desk({ shown }: { shown: Ticket }) {
  const nota = useNotaPrint({ ticket: shown, shopName: "Melati" });

  return (
    <>
      <NotaButton nota={nota} />
      <p>{nota.failure}</p>
    </>
  );
}

const show = (shown = ticket) => renderPage(() => <Desk shown={shown} />);

/** Prints a ticket that the server has as given. */
async function printNota(changes: Partial<Ticket> = {}) {
  api.on[TICKET] = ok({ ...ticket, ...changes });
  await show();
  await press("Print nota");
}

const nota = () => screen.queryByRole("article", { name: "Nota W-0017" });

/** The nota, piece by piece. */
const lines = () =>
  [...(nota()?.querySelectorAll("p, dl > div") ?? [])].map(({ children }) =>
    [...children].map(({ textContent }) => textContent).join(" | "),
  );

const text = () => nota()?.textContent ?? "";

const printButton = () => screen.queryByRole("button", { name: "Print nota" });
const NOT_CONFIRMED = /wasn't printed, because the server didn't confirm/;

describe("a nota", () => {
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
    expect(text()).toContain("BELUM DIBAYARper 25 Des 2026 14.30");
    expect(text()).toContain("Mohon bawa nota ini");
    expect(text()).not.toContain("LUNAS");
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
    fireEvent.click(button("Print nota"), { detail: 1 });
    fireEvent.click(button("Print nota"), { detail: 2 });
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
    expect(text()).toContain("LUNAS");
    expect(print).toHaveBeenCalledTimes(1);

    api.on[TICKET] = ok(ticket);
    await press("Print nota");
    expect(text()).toContain("BELUM DIBAYAR");
    expect(print).toHaveBeenCalledTimes(2);
  });

  it("018 A7: isn't possible while disconnected", async () => {
    api.on[TICKET] = ok(ticket);
    await show();
    act(() => onlineManager.setOnline(false));
    expect(printButton()?.ariaDisabled).toBe("true");
    await press("Print nota");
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
      await press("Print nota");
      screen.getByText(NOT_CONFIRMED);
      expect(nota()).toBeNull();
      expect(print).not.toHaveBeenCalled();

      api.on[key] = answer;
      await press("Print nota");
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
    await press("Print nota");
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
