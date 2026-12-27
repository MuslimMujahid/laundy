import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronLeftIcon, PrinterIcon } from "lucide-react";
import { singlePress } from "@/components/forms/single-press";
import { LoadFailure } from "@/components/shop/load-failure";
import { StaleNotice } from "@/components/shop/stale-notice";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { getErrorStatus, isRefused } from "@/lib/services/api/api";
import { shopDetailsQueryOptions } from "@/lib/services/api/shop-details/shop-details.queries";
import { ticketQueryOptions } from "@/lib/services/api/tickets/tickets.queries";
import { cn } from "@/lib/utils/cn";
import { Nota } from "./nota";
import { whyNoNota } from "./why-no-nota";

const HINT_ID = "print-hint";

type NotaPageProps = {
  reference: string;
  shopName: string;
  /** Whether they can fill in what a nota says about the shop. */
  isOwner: boolean;
};

/** The nota of one ticket as it is now. Printing leaves out all the rest. */
export function NotaPage({ reference, shopName, isOwner }: NotaPageProps) {
  const query = useQuery(ticketQueryOptions(reference));
  const detailsQuery = useQuery(shopDetailsQueryOptions());
  const isOnline = useIsOnline();

  // An answer such as 403 replaces what was shown.
  const ticket = isRefused(query.error) ? undefined : query.data?.data;
  const reasonForNone = ticket ? whyNoNota(ticket) : null;

  const details = isRefused(detailsQuery.error)
    ? undefined
    : detailsQuery.data?.data;

  // A nota with an old payment status is worse than none.
  const isStale = !isOnline || query.isError || detailsQuery.isError;

  const hasNota =
    ticket !== undefined && details !== undefined && reasonForNone === null;

  return (
    <div className="@container px-4 pt-2 pb-8 lg:px-8 lg:pt-5 lg:pb-10 print:p-0">
      {/* Also takes the address and the date off the paper. */}
      <style>{"@page { margin: 0; }"}</style>

      <div
        className={cn(
          "grid gap-6 print:block",
          hasNota && "@lg:grid-cols-[minmax(0,22rem)_auto] @lg:gap-x-10",
        )}
      >
        <div className="flex flex-col gap-4 print:hidden">
          <Link
            to="/tickets/$reference"
            params={{ reference }}
            search={true}
            className="flex h-11 items-center gap-1 self-start rounded-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring"
          >
            <ChevronLeftIcon aria-hidden="true" className="size-5" />
            Back to the ticket
          </Link>
          <h1 className="text-2xl font-bold lg:text-3xl">
            Nota {ticket?.reference}
          </h1>
          {hasNota && isStale ? (
            <StaleNotice
              confirmedAt={Math.min(
                query.dataUpdatedAt,
                detailsQuery.dataUpdatedAt,
              )}
              timeZone={ticket.timeZone}
            />
          ) : null}
          {hasNota ? (
            <>
              <Button
                size="lg"
                focusableWhenDisabled
                disabled={isStale}
                aria-describedby={HINT_ID}
                {...singlePress(() => window.print())}
              >
                <PrinterIcon aria-hidden="true" />
                Print
              </Button>
              <p id={HINT_ID} role="status" className="text-muted-foreground">
                {isStale
                  ? "This can't be printed until the server confirms that it is up to date."
                  : "Choose the printer and its paper in the next window, or save it as a PDF there."}
              </p>
              {isOwner && details.version === 0 ? (
                <p className="border-t pt-4">
                  It has no address, phone number or terms yet.{" "}
                  <Link
                    to="/shop-details"
                    className="rounded-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    Add them for every nota
                  </Link>
                </p>
              ) : null}
            </>
          ) : null}
          {ticket && reasonForNone !== null ? (
            <Alert>
              <AlertTitle>There is no nota for this ticket</AlertTitle>
              <AlertDescription>{reasonForNone}</AlertDescription>
            </Alert>
          ) : null}

          {!ticket && getErrorStatus(query.error) === 404 ? (
            <Alert>
              <AlertTitle>No ticket has the reference {reference}</AlertTitle>
              <AlertDescription>
                Check the label on the bag, then search again.
              </AlertDescription>
            </Alert>
          ) : null}

          {!ticket && query.isError && getErrorStatus(query.error) !== 404 ? (
            <LoadFailure
              title="Couldn't load the ticket"
              error={query.error}
              isRetrying={query.isFetching}
              onRetry={() => void query.refetch()}
            />
          ) : null}

          {ticket && !details && reasonForNone === null ? (
            detailsQuery.isError || !isOnline ? (
              <LoadFailure
                title="Couldn't load what the nota says about the shop"
                error={detailsQuery.error}
                isRetrying={detailsQuery.isFetching}
                onRetry={() => void detailsQuery.refetch()}
              />
            ) : (
              <p aria-busy="true">Loading the nota…</p>
            )
          ) : null}

          {!ticket && !query.isError ? (
            <p aria-busy="true">
              {isOnline
                ? "Loading ticket…"
                : "Disconnected. Waiting for the network…"}
            </p>
          ) : null}
        </div>

        {hasNota ? (
          // The browser's own menu can print too.
          <div
            className={cn(
              "flex justify-center @lg:pt-3",
              isStale ? "print:hidden" : "print:block print:p-0",
            )}
          >
            <Nota
              ticket={ticket}
              shopName={shopName}
              texts={details}
              confirmedAt={query.dataUpdatedAt}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
