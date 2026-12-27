import { describe, expect, it } from "vitest";
import type {
  Ticket,
  TicketLine,
} from "@/lib/services/api/tickets/tickets.api";
import { getNextStep } from "./next-step";
import { getAnswers, type TicketDoubts } from "./ticket-answers";

/** 14:30 at the shop. */
const NOW = Date.parse("2026-12-26T07:30:00.000Z");

const line = (
  label: string,
  progress: TicketLine["progress"] = "ready",
): TicketLine => ({
  id: label,
  serviceId: label,
  label,
  unit: "piece",
  quantity: 1,
  unitPriceIdr: 27_000,
  amountIdr: 27_000,
  progress,
  revision: 1,
  completedAt: null,
});

const payment: NonNullable<Ticket["payment"]> = {
  actionId: "paid",
  amountIdr: 54_000,
  method: "cash",
  hasPhoto: false,
  missingPhotoReason: null,
  staffName: "Ani",
  recordedAt: "2026-12-26T04:48:00.000Z",
};

const collection: NonNullable<Ticket["collection"]> = {
  actionId: "collected",
  staffName: "Budi",
  collectedAt: "2026-12-26T07:05:00.000Z",
};

const hold: Ticket["holds"][number] = {
  actionId: "hold",
  kind: "dispute",
  reason: "The customer counts one more shirt",
  staffName: "Ani",
  openedAt: "2026-12-26T05:00:00.000Z",
  resolution: null,
};

/** Everything is done, and nothing is paid. */
const ticketOf = (changes: Partial<Ticket> = {}): Ticket => ({
  id: "ticket",
  reference: "W-0008",
  customerName: "Ibu Sari",
  customerPhone: null,
  intakeAt: "2026-12-25T02:00:00.000Z",
  promisedAt: "2026-12-27T10:00:00.000Z",
  timeZone: "Asia/Jakarta",
  totalIdr: 54_000,
  status: "ready",
  readyAt: "2026-12-26T04:00:00.000Z",
  lines: [line("Cuci Setrika"), line("Bed Cover")],
  changes: [],
  payment: null,
  collection: null,
  holds: [],
  revision: 1,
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
  ...changes,
});

const CERTAIN: TicketDoubts = {
  isOnline: true,
  payment: false,
  collection: false,
  isCollectedByOthers: false,
  departure: false,
  delivery: false,
  line: false,
  hold: false,
  order: false,
};

const answersTo = (
  ticket: Ticket,
  doubts: Partial<TicketDoubts> = {},
  canSettle = false,
) =>
  getAnswers(ticket, {
    now: NOW,
    canSettle,
    doubts: { ...CERTAIN, ...doubts },
  }).map(({ question, answer, detail }) =>
    `${question} ${answer}. ${detail}`.replaceAll("\u00a0", " "),
  );

const READY = "Ready? Yes. Both services are done";
const UNPAID = "Paid? Not yet. Rp54,000 to pay";
const PAID = "Paid? Yes. Rp54,000 in cash to Ani at 11:48";

describe("014 A5: the three answers", () => {
  it.each([
    [
      "work is left",
      ticketOf({
        lines: [line("Cuci Setrika"), line("Bed Cover", "received")],
      }),
      [
        "Ready? Not yet. 1 of 2 left: Bed Cover",
        UNPAID,
        "Hand over? No, wait. Finish the Bed Cover first",
      ],
    ],
    [
      "it isn't paid",
      ticketOf(),
      [READY, UNPAID, "Hand over? No, wait. Take the payment first"],
    ],
    [
      "it can go home",
      ticketOf({ payment }),
      [READY, PAID, "Hand over? Yes. Compare the number first"],
    ],
    [
      "it is on hold",
      ticketOf({ payment, holds: [hold] }),
      [READY, PAID, "Hand over? No, on hold. The owner has to settle it"],
    ],
    [
      "it is collected",
      ticketOf({ payment, collection, status: "collected" }),
      [READY, PAID, "Collected? Yes. Confirmed by Budi at 14:05"],
    ],
    [
      "the records came back from a backup",
      ticketOf({
        recovery: {
          recordsUntil: "2026-12-25T16:00:00.000Z",
          startedAt: "2026-12-26T02:00:00.000Z",
        },
      }),
      [
        "Ready? Not known yet. Done in the backup",
        "Paid? Not known yet. Not paid in the backup",
        "Hand over? No, wait. An owner has to check it first",
      ],
    ],
  ])("fit when %s", (_, ticket, expected) => {
    expect(answersTo(ticket)).toEqual(expected);
  });

  it("tell an owner where to settle a hold", () => {
    expect(answersTo(ticketOf({ payment, holds: [hold] }), {}, true)[2]).toBe(
      "Hand over? No, on hold. Settle it below",
    );
  });

  it("never say yes to a handover while anything is unknown", () => {
    const ticket = ticketOf({ payment });

    const doubts: Partial<TicketDoubts>[] = [
      { isOnline: false },
      { collection: true },
      { isCollectedByOthers: true },
      { line: true },
      { hold: true },
      { order: true },
    ];

    for (const doubt of doubts) {
      expect(answersTo(ticket, doubt)[2], JSON.stringify(doubt)).not.toMatch(
        /\? Yes/,
      );
    }
  });

  it("never ask for a payment that may have been made", () => {
    const [, paid, handOver] = answersTo(ticketOf(), { payment: true });

    expect(paid).toBe("Paid? Not known yet. Check before asking again");
    expect(handOver).toBe("Hand over? No, wait. Check the payment first");
  });

  it("name no total while a correction may have changed it", () => {
    expect(answersTo(ticketOf(), { order: true })[1]).toBe(
      "Paid? Total not known. Check before taking money",
    );
  });
});

describe("014 A5: the next step", () => {
  const stepOf = (ticket: Ticket, isOnline = true, isWebOnly = true) =>
    getNextStep(ticket, { now: NOW, isOnline, isWebOnly });

  it("goes on with what someone has started", () => {
    const lines = [
      line("Cuci Setrika", "received"),
      line("Bed Cover", "in_progress"),
    ];

    expect(stepOf(ticketOf({ lines }))).toMatchObject({
      kind: "service",
      title: "Next: finish the Bed Cover",
      detail: "2 of 2 services are left.",
    });
  });

  it("is the payment, and then the collection", () => {
    expect(stepOf(ticketOf())?.title).toBe("Next: take the payment");

    expect(stepOf(ticketOf({ payment }))?.title).toBe(
      "Next: hand over the laundry",
    );
  });

  it("asks for the proof if the customer lost the ticket", () => {
    const holds = [
      {
        ...hold,
        kind: "lost_ticket" as const,
        resolution: {
          actionId: "settled",
          proof: "phone_check" as const,
          note: "Called the number on the ticket",
          staffName: "Bu Ratna",
          resolvedAt: "2026-12-26T06:00:00.000Z",
        },
      },
    ];

    expect(stepOf(ticketOf({ payment, holds }))?.detail).toMatch(
      /^The customer has no ticket\. Compare the bag with the accepted proof/,
    );
  });

  it.each([
    ["on hold", ticketOf({ payment, holds: [hold] })],
    ["collected", ticketOf({ payment, collection })],
    [
      "not checked",
      ticketOf({
        payment,
        recovery: {
          recordsUntil: "2026-12-25T16:00:00.000Z",
          startedAt: "2026-12-26T02:00:00.000Z",
        },
      }),
    ],
  ])("is nothing while an order is %s", (_, ticket) => {
    expect(stepOf(ticket)).toBeNull();
  });

  it("leaves money to the designated phone where a shop has one", () => {
    expect(stepOf(ticketOf(), true, false)?.detail).toBe(
      "Payments are recorded on this shop's designated phone.",
    );
  });

  it.each([
    ["service", ticketOf({ lines: [line("Bed Cover", "received")] })],
    ["payment", ticketOf()],
    ["collection", ticketOf({ payment })],
  ])("says that a %s has to wait for the connection", (kind, ticket) => {
    expect(stepOf(ticket, false)).toMatchObject({
      kind,
      title: "Disconnected",
    });
  });
});
