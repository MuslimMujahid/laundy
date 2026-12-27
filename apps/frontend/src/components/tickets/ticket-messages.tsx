import { CheckIcon, ClockIcon, TriangleAlertIcon } from "lucide-react";
import { t } from "@/lib/i18n";
import type {
  Ticket,
  TicketMessage,
} from "@/lib/services/api/tickets/tickets.api";
import { describePast } from "@/lib/utils/shop-time";

const NEWS: Record<TicketMessage["kind"], () => string> = {
  received: () => t("it was taken in"),
  ready: () => t("everything is ready"),
  on_the_way: () => t("it is on its way"),
  paid: () => t("the payment was received"),
};

const FAILURES: Record<
  Extract<TicketMessage, { state: "failed" }>["reason"],
  () => string
> = {
  not_on_whatsapp: () => t("this number isn't on WhatsApp"),
  refused: () => t("WhatsApp refused the message"),
  too_late: () => t("WhatsApp couldn't be reached in time"),
};

type TicketMessagesProps = {
  ticket: Pick<
    Ticket,
    "messages" | "readyAt" | "customerPhone" | "timeZone" | "collection"
  >;
  now: number;
};

/** What the customer was told on WhatsApp, and whom staff have to call. */
export function TicketMessages({
  ticket: { messages, readyAt, customerPhone, timeZone, collection },
  now,
}: TicketMessagesProps) {
  if (messages.length === 0) {
    return null;
  }

  const wasToldTooEarly =
    !readyAt &&
    messages.some(({ kind, state }) => kind === "ready" && state === "sent");

  // Only a corrected number makes it unclear which one a message went to.
  const hasSeveralNumbers =
    new Set(messages.map(({ phone }) => phone)).size > 1;

  return (
    <ul aria-label={t("WhatsApp messages")} className="flex flex-col gap-2">
      {messages.map((message) => (
        <li key={`${message.kind} ${message.phone}`} className="flex gap-3">
          <MessageIcon state={message.state} />
          <p className="min-w-0 break-words">
            <MessageState
              message={message}
              customerPhone={customerPhone}
              timeZone={timeZone}
              now={now}
            />
            {hasSeveralNumbers ? ` (+${message.phone})` : null}
          </p>
        </li>
      ))}
      {wasToldTooEarly && !collection ? (
        <li className="flex gap-3 font-semibold text-destructive">
          <MessageIcon state="failed" />
          <p>
            {t(
              "It isn't ready any more. Call the customer, because they won't get another message.",
            )}
          </p>
        </li>
      ) : null}
    </ul>
  );
}

type MessageStateProps = {
  message: TicketMessage;
  customerPhone: string | null;
  timeZone: string;
  now: number;
};

function MessageState({
  message,
  customerPhone,
  timeZone,
  now,
}: MessageStateProps) {
  const news = NEWS[message.kind]();

  switch (message.state) {
    case "sent":
      return t("Told on WhatsApp that {news}, {time}.", {
        news,
        time: describePast(message.sentAt, timeZone, now),
      });
    case "waiting":
      return t("Waiting to tell the customer on WhatsApp that {news}.", {
        news,
      });
    case "failed":
      return (
        <>
          <span className="font-semibold text-destructive">
            {t("Not told that {news}:", { news })}
          </span>{" "}
          {FAILURES[message.reason]()}.{" "}
          {message.kind === "ready"
            ? t("Call {phone}.", { phone: customerPhone ?? "" })
            : null}
        </>
      );
  }
}

function MessageIcon({ state }: Pick<TicketMessage, "state">) {
  const props = { "aria-hidden": true, className: "mt-0.5 size-5 shrink-0" };

  switch (state) {
    case "sent":
      return <CheckIcon {...props} />;
    case "waiting":
      return <ClockIcon {...props} />;
    case "failed":
      return <TriangleAlertIcon {...props} />;
  }
}
