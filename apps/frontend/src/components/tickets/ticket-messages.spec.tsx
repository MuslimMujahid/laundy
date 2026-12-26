import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import type { TicketMessage } from "@/lib/services/api/tickets/tickets.api";
import { TicketMessages } from "./ticket-messages";

const PHONE = "6281234567890";
const SENT_AT = "2026-12-25T07:12:00.000Z";
const NOW = Date.parse("2026-12-25T07:30:00.000Z");

type Shown = Partial<Parameters<typeof TicketMessages>[0]["ticket"]>;

function show(messages: TicketMessage[], ticket: Shown = {}) {
  render(
    <TicketMessages
      ticket={{
        messages,
        readyAt: SENT_AT,
        customerPhone: "0812 3456 7890",
        timeZone: "Asia/Jakarta",
        collection: null,
        ...ticket,
      }}
      now={NOW}
    />,
  );

  const list = screen.queryByRole("list", { name: "WhatsApp messages" });

  return list
    ? within(list)
        .getAllByRole("listitem")
        .map(({ textContent }) => textContent)
    : [];
}

it("shows nothing for a customer who gets no messages", () => {
  expect(show([])).toEqual([]);
});

it("017 A22: says what the customer was told, and what waits", () => {
  expect(
    show([
      { kind: "received", phone: PHONE, state: "sent", sentAt: SENT_AT },
      { kind: "ready", phone: PHONE, state: "waiting" },
    ]),
  ).toEqual([
    "Told on WhatsApp that it was taken in, at 14:12.",
    "Waiting to tell the customer on WhatsApp that everything is ready.",
  ]);
});

it.each([
  ["not_on_whatsapp", "this number isn't on WhatsApp"],
  ["refused", "WhatsApp refused the message"],
  ["too_late", "WhatsApp couldn't be reached in time"],
] as const)("017 A22: says to call after %s", (reason, words) => {
  expect(
    show([{ kind: "ready", phone: PHONE, state: "failed", reason }]),
  ).toEqual([
    `Not told that everything is ready: ${words}. Call 0812 3456 7890.`,
  ]);
});

it.each([
  ["received", "it was taken in"],
  ["paid", "the payment was received"],
] as const)("017 A30: doesn't ask for a call about %s", (kind, news) => {
  expect(
    show([{ kind, phone: PHONE, state: "failed", reason: "too_late" }]),
  ).toEqual([`Not told that ${news}: WhatsApp couldn't be reached in time. `]);
});

it("says to call when it isn't ready any more", () => {
  const messages: TicketMessage[] = [
    { kind: "ready", phone: PHONE, state: "sent", sentAt: SENT_AT },
  ];

  expect(show(messages, { readyAt: null })[1]).toMatch(
    /isn't ready any more. Call the customer/,
  );
});

it("tells numbers apart once the number was corrected", () => {
  expect(
    show([
      { kind: "ready", phone: "6281200000000", state: "sent", sentAt: SENT_AT },
      { kind: "ready", phone: PHONE, state: "waiting" },
    ]),
  ).toEqual([
    "Told on WhatsApp that everything is ready, at 14:12. (+6281200000000)",
    "Waiting to tell the customer on WhatsApp that everything is ready. (+6281234567890)",
  ]);
});
