import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Loading } from "@/components/brand/loading";
import { ConfirmPanel } from "@/components/forms/confirm-panel";
import { LoadFailure } from "@/components/shop/load-failure";
import { Page, Panel } from "@/components/shop/page";
import { StaleNotice } from "@/components/shop/stale-notice";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { isRefused, toApiError } from "@/lib/services/api/api";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import type { WhatsappStatus } from "@/lib/services/api/whatsapp/whatsapp.api";
import {
  useSwitchWhatsapp,
  whatsappStatusQueryOptions,
} from "@/lib/services/api/whatsapp/whatsapp.queries";
import { ConnectNumber } from "./connect-number";

const BLOCKED_REASON_ID = "whatsapp-blocked-reason";

type WhatsappProps = { session: Pick<ShopSession, "membershipId" | "shop"> };

/** Where the owner connects the shop's number, and turns messages on or off. */
export function Whatsapp({ session: { membershipId, shop } }: WhatsappProps) {
  const [openPart, setOpenPart] = useState<"connect" | "stop" | null>(null);

  const query = useQuery(
    whatsappStatusQueryOptions({ isConnecting: openPart === "connect" }),
  );

  const change = useSwitchWhatsapp();
  const isOnline = useIsOnline();
  const contentRef = useRef<HTMLElement>(null);
  const focusHandlers = useFocusRecovery(contentRef);

  // An answer such as 403 replaces what was shown.
  const status = isRefused(query.error) ? undefined : query.data?.data;
  const hasFailed = !status && query.errorUpdateCount > 0;

  const busyReason = change.isPending ? "Saving…" : null;

  const blockedReason = isOnline
    ? busyReason
    : "Disconnected. Nothing can be changed until the connection is back.";

  const switchTo = (to: "on" | "off") => {
    setOpenPart(null);
    change.mutate({ membershipId, to });
  };

  const button = (label: string, onClick: () => void, isMain = true) => (
    <Button
      variant={isMain ? "default" : "outline"}
      focusableWhenDisabled
      disabled={blockedReason !== null}
      aria-describedby={BLOCKED_REASON_ID}
      onClick={onClick}
    >
      {label}
    </Button>
  );

  const askToStop = (label: string) =>
    button(label, () => setOpenPart("stop"), false);

  const linkState = status?.link.state;

  const hasChoices =
    status?.isOn === true || linkState === "linked" || linkState === "unlinked";

  return (
    <section
      ref={contentRef}
      aria-labelledby="whatsapp-title"
      tabIndex={-1}
      className="focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      {...focusHandlers}
    >
      <Page>
        <h1 id="whatsapp-title" className="text-2xl font-bold lg:text-3xl">
          WhatsApp messages
        </h1>

        {status && (!isOnline || query.isError) ? (
          <StaleNotice
            confirmedAt={query.dataUpdatedAt}
            timeZone={shop.timeZone}
          />
        ) : null}

        {change.isError ? (
          <Alert variant="destructive">
            <AlertTitle>That didn&apos;t work completely</AlertTitle>
            <AlertDescription>
              {toApiError(change.error, "Please try again").message}. Below is
              how things are now.
            </AlertDescription>
          </Alert>
        ) : null}

        {status ? (
          <>
            <StatusNotice status={status} />

            {openPart === "stop" ? (
              <ConfirmPanel
                title="Stop sending messages?"
                confirmLabel="Yes, stop"
                blockedReason={blockedReason}
                onCancel={() => setOpenPart(null)}
                onConfirm={() => switchTo("off")}
              >
                Customers get no more messages, also about orders that are here
                now. The shop&apos;s number is disconnected, and connecting it
                again takes a new code.
              </ConfirmPanel>
            ) : null}

            {openPart !== "stop" && hasChoices ? (
              <Panel className="lg:p-8">
                {linkState === "unlinked" && openPart === "connect" ? (
                  <ConnectNumber
                    membershipId={membershipId}
                    onStop={() => setOpenPart(null)}
                  />
                ) : null}

                {linkState === "unlinked" && openPart !== "connect" ? (
                  <>
                    <div className="flex max-w-prose flex-col gap-3">
                      <p>
                        Customers who agree get a message when their order is
                        taken in, one when they have paid, and one when
                        everything is ready. Messages come from the shop&apos;s
                        own number.
                      </p>
                      <p>
                        <strong>Use a separate number for this.</strong>{" "}
                        WhatsApp doesn&apos;t support this kind of connection,
                        and can block a number that uses it. Don&apos;t use the
                        number that your customers know.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      {button("Connect the number", () =>
                        setOpenPart("connect"),
                      )}
                      {status.isOn ? askToStop("Stop messages") : null}
                    </div>
                  </>
                ) : null}

                {linkState === "linked" ? (
                  <div className="flex flex-wrap gap-3">
                    {status.isOn
                      ? null
                      : button("Start sending messages", () => switchTo("on"))}
                    {askToStop(
                      status.isOn ? "Stop messages" : "Disconnect the number",
                    )}
                  </div>
                ) : null}

                {(linkState === "unavailable" || linkState === "not_set_up") &&
                status.isOn ? (
                  <div>{askToStop("Stop messages")}</div>
                ) : null}

                {openPart === "connect" && linkState === "unlinked" ? null : (
                  <p
                    id={BLOCKED_REASON_ID}
                    role="status"
                    className="text-muted-foreground empty:absolute"
                  >
                    {blockedReason}
                  </p>
                )}
              </Panel>
            ) : null}

            <Examples examples={status.examples} />
          </>
        ) : null}

        {hasFailed || (!status && !isOnline) ? (
          <LoadFailure
            title="Couldn't load this page"
            error={query.error}
            isRetrying={query.isFetching}
            onRetry={() => void query.refetch()}
          />
        ) : null}

        {!status && !hasFailed && isOnline ? (
          <Loading>Asking WhatsApp…</Loading>
        ) : null}
      </Page>
    </section>
  );
}

/** How it is now, in one sentence, and what that means for customers. */
function StatusNotice({ status: { isOn, link } }: { status: WhatsappStatus }) {
  switch (link.state) {
    case "linked": {
      const number = link.phone ? `+${link.phone}` : "the shop's number";

      return isOn ? (
        <Alert role="status" variant="success">
          <AlertTitle>Customers get messages from {number}</AlertTitle>
          <AlertDescription>
            Counter staff ask each customer, and tick a box on the new ticket.
          </AlertDescription>
        </Alert>
      ) : (
        <Alert role="status">
          <AlertTitle>{number} is connected</AlertTitle>
          <AlertDescription>
            Nobody gets a message until you start. Check that this is the right
            number first.
          </AlertDescription>
        </Alert>
      );
    }

    case "unlinked":
      return isOn ? (
        <Alert variant="destructive">
          <AlertTitle>The shop&apos;s number isn&apos;t connected</AlertTitle>
          <AlertDescription>
            Messages wait for some hours. Connect the number again to send them.
            Tickets show which customers weren&apos;t told.
          </AlertDescription>
        </Alert>
      ) : (
        <Alert role="status">
          <AlertTitle>Customers get no messages</AlertTitle>
          <AlertDescription>No number is connected yet.</AlertDescription>
        </Alert>
      );

    case "unavailable":
      return (
        <Alert variant="destructive">
          <AlertTitle>WhatsApp can&apos;t be reached right now</AlertTitle>
          <AlertDescription>
            {isOn
              ? "Messages wait for some hours, and are sent once it is back. Tickets show which customers weren't told."
              : "This page checks again every minute."}
          </AlertDescription>
        </Alert>
      );

    case "not_set_up":
      return (
        <Alert role="status">
          <AlertTitle>WhatsApp isn&apos;t set up on this server</AlertTitle>
          <AlertDescription>
            Ask whoever runs the server to add it. The README of Laundy says
            how.
          </AlertDescription>
        </Alert>
      );
  }
}

/** WhatsApp shows the words between two asterisks in bold. */
const withBold = (text: string) =>
  text
    .split(/\*(\S[^*\n]*)\*/)
    .map((part, index) =>
      index % 2 === 1 ? <strong key={index}>{part}</strong> : part,
    );

function Examples({ examples }: Pick<WhatsappStatus, "examples">) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-xl font-bold">What customers read</h2>
      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(
          [
            ["When an order is taken in", examples.received],
            ["When everything is ready", examples.ready],
            ["When they have paid", examples.paid],
          ] as const
        ).map(([title, text]) => (
          <figure key={title} className="soft-card p-4 sm:p-6">
            <figcaption className="mb-3 font-semibold">{title}</figcaption>
            <p lang="id" className="break-words whitespace-pre-line">
              {withBold(text)}
            </p>
          </figure>
        ))}
      </div>
    </div>
  );
}
