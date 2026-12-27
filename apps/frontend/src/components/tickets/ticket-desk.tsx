import { Link } from "@tanstack/react-router";
import { ChevronLeftIcon } from "lucide-react";
import { NotaPage } from "@/components/nota/nota-page";
import { RecoveryNotice } from "@/components/shop/recovery-notice";
import { useTicketSearch } from "@/lib/hooks/use-ticket-search";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import type { TicketList as TicketListName } from "@/lib/services/api/tickets/tickets.api";
import { cn } from "@/lib/utils/cn";
import { PendingActionsNotice } from "./pending-actions-notice";
import { TicketBrowser } from "./ticket-browser";
import { TicketView } from "./ticket-view";

type TicketDeskProps = {
  list: TicketListName;
  /** The ticket that is open, if any. */
  reference: string | undefined;
  /** Whether it shows the nota of that ticket instead. */
  isNotaOpen: boolean;
  session: ShopSession;
};

/** The lists on the left, and the open ticket beside them. */
export function TicketDesk({
  list,
  reference,
  isNotaOpen,
  session,
}: TicketDeskProps) {
  const { shop, membershipId, roles, recoveries } = session;
  const isCounterStaff = roles.includes("counter");
  const { text } = useTicketSearch(membershipId);
  const isOpen = reference !== undefined;

  return (
    <div className="flex flex-1 flex-col lg:flex-row print:block">
      <div
        className={cn(
          "flex-col bg-card lg:sticky lg:top-18 lg:flex lg:h-[calc(100dvh-4.5rem)] lg:w-[35%] lg:max-w-125 lg:min-w-96 lg:shrink-0 lg:overflow-y-auto print:hidden",
          // There is no room for both on a phone.
          isOpen ? "hidden" : "flex flex-1 lg:flex-none",
        )}
      >
        <h1 className="sr-only">Tickets</h1>
        {isCounterStaff && !isOpen ? (
          <PendingActionsNotice shopId={shop.id} />
        ) : null}
        <TicketBrowser
          list={list}
          membershipId={membershipId}
          timeZone={shop.timeZone}
          recoveries={recoveries}
        />
      </div>

      <div
        className={cn(
          "min-w-0 flex-1 flex-col print:block",
          isOpen || recoveries.length > 0
            ? "flex"
            : "hidden items-center justify-center lg:flex",
          !isOpen && "order-first lg:order-none",
        )}
      >
        {reference === undefined ? (
          <NoTicketOpen session={session} />
        ) : isNotaOpen ? (
          <NotaPage
            key={reference}
            reference={reference}
            shopName={shop.name}
            isOwner={roles.includes("owner")}
          />
        ) : (
          <div className="flex flex-col gap-4 px-4 pt-2 pb-8 lg:gap-5 lg:px-8 lg:pt-7 lg:pb-10">
            <Link
              to="/tickets"
              search={true}
              className="flex h-11 items-center gap-1 self-start rounded-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring lg:hidden"
            >
              <ChevronLeftIcon aria-hidden="true" className="size-5" />
              {text === null ? "All tickets" : "Search results"}
            </Link>
            <TicketView
              key={reference}
              reference={reference}
              membershipId={membershipId}
              canChangeProgress={roles.includes("processing")}
              isCounterStaff={isCounterStaff}
              isOwnerAtShop={roles.includes("owner")}
              shop={shop}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function NoTicketOpen({
  session: { recoveries, shop },
}: {
  session: ShopSession;
}) {
  if (recoveries.length > 0) {
    return (
      <div className="p-4 lg:px-8 lg:py-7">
        <RecoveryNotice recoveries={recoveries} timeZone={shop.timeZone} />
      </div>
    );
  }

  return (
    <div className="flex max-w-120 flex-col gap-2 p-8">
      <h2 className="text-2xl font-bold">Choose a ticket</h2>
      <p className="text-lg text-muted-foreground">
        Or search by the number on the bag, a name, or at least 4 digits of a
        phone number.
      </p>
    </div>
  );
}
