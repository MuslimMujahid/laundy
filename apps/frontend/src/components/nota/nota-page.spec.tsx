import { focusManager, onlineManager } from "@tanstack/react-query";
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ShopDetails } from "@/lib/services/api/shop-details/shop-details.api";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { createFakeApi, ok, refused } from "@/lib/testing/fake-api";
import { button, renderPage } from "@/lib/testing/render-page";
import { settle } from "@/lib/testing/settle";
import { stopClock } from "@/lib/testing/ticket-page";
import { NotaPage } from "./nota-page";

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
  api.on[DETAILS] = ok(noDetails);
  vi.stubGlobal("print", print);
});

afterEach(() => {
  vi.unstubAllGlobals();
  act(() => onlineManager.setOnline(true));
  focusManager.setFocused(undefined);
});

const show = (isOwner = false) =>
  renderPage(() => (
    <NotaPage reference="W-0017" shopName="Melati" isOwner={isOwner} />
  ));

async function open(changes: Partial<Ticket> = {}) {
  api.on[TICKET] = ok({ ...ticket, ...changes });
  await show();
}

const nota = () => screen.queryByRole("article", { name: "Nota W-0017" });

/** The nota, piece by piece. */
const lines = () =>
  [...(nota()?.querySelectorAll("p, dl > div") ?? [])].map(({ children }) =>
    [...children].map(({ textContent }) => textContent).join(" | "),
  );

const text = () => nota()?.textContent ?? "";

const printButton = () => screen.queryByRole("button", { name: "Print" });

function returnToTab() {
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
}

describe("a nota", () => {
  it("018 A1: says what was taken in and what it costs", async () => {
    await open();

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
    await open({ payment });
    expect(text()).toContain("LUNASQRIS, 25 Des 2026 14.20");
    expect(text()).not.toContain("BELUM");
  });

  it("018 A3: doesn't guess how it was paid", async () => {
    await open({ payment: { ...payment, method: null } });
    expect(text()).toContain("LUNAS25 Des 2026 14.20");
  });

  it("018 A4: says when it was handed over", async () => {
    await open({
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
    await open({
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
  it("018 A9: opens the print window, once for a double click", async () => {
    await open();
    fireEvent.click(button("Print"), { detail: 1 });
    fireEvent.click(button("Print"), { detail: 2 });
    expect(print).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["the connection is lost", () => onlineManager.setOnline(false)],
    [
      "the ticket can't be loaded again",
      () => {
        api.on[TICKET] = "no reply";
        returnToTab();
      },
    ],
    [
      "the shop details can't be loaded again",
      () => {
        api.on[DETAILS] = "no reply";
        returnToTab();
      },
    ],
  ])("018 A7: isn't possible once %s", async (_, lose) => {
    await open();
    act(lose);
    await settle();
    screen.getByText("This may be out of date");
    expect(printButton()?.ariaDisabled).toBe("true");
    screen.getByText(/can't be printed until/);
    fireEvent.click(button("Print"), { detail: 1 });
    expect(print).not.toHaveBeenCalled();
  });
});

describe("without a nota", () => {
  it.each([
    [
      "was cancelled",
      {
        cancellation: {
          actionId: "a",
          reason: "Changed their mind",
          staffName: "Rina",
          cancelledAt: "2026-12-25T07:12:00.000Z",
        },
      },
      /This order was cancelled/,
    ],
    [
      "has to be checked",
      {
        recovery: {
          recordsUntil: "2026-12-25T07:12:00.000Z",
          startedAt: "2026-12-25T07:20:00.000Z",
        },
      },
      /an owner has to check it first/,
    ],
  ])("018 A6: a ticket that %s says why", async (_, change, reason) => {
    await open(change);
    screen.getByText(reason);
    expect(nota()).toBeNull();
    expect(printButton()).toBeNull();
  });

  it("018 A8: an unknown ticket says so", async () => {
    api.on[TICKET] = refused(404);
    await show();
    screen.getByText("No ticket has the reference W-0017");
    expect(printButton()).toBeNull();
  });

  it("a ticket that can't be loaded can be tried again", async () => {
    api.on[TICKET] = "no reply";
    await show();
    api.on[TICKET] = ok(ticket);
    fireEvent.click(button("Try again"));
    await settle();
    expect(nota()).not.toBeNull();
  });
});

describe("what a nota says about the shop", () => {
  const link = () => screen.queryByRole("link", { name: /^Add them/ });

  it("019 A14: is above and below the order, as the owner wrote it", async () => {
    api.on[DETAILS] = ok(details);
    await open();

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
    await open();
    expect(text()).toContain("Sleman");
    expect(text()).not.toMatch(/Telp|Ketentuan/);
  });

  it("019 A15: must be known before anything can be printed", async () => {
    api.on[DETAILS] = "no reply";
    await open();
    screen.getByText("Couldn't load what the nota says about the shop");
    expect(nota()).toBeNull();
    expect(printButton()).toBeNull();

    api.on[DETAILS] = ok(details);
    fireEvent.click(button("Try again"));
    await settle();
    expect(text()).toContain("Sleman");
  });

  it("019 A16: can be filled in by an owner, who sees where", async () => {
    api.on[TICKET] = ok(ticket);
    await show(true);
    expect(link()?.getAttribute("href")).toBe("/shop-details");
  });

  it("019 A16: isn't offered to staff, or once it is filled in", async () => {
    await open();
    expect(link()).toBeNull();
    cleanup();
    api.on[DETAILS] = ok(details);
    await show(true);
    expect(nota()).not.toBeNull();
    expect(link()).toBeNull();
  });
});
