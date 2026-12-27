import { Link } from "@tanstack/react-router";
import { Page } from "@/components/shop/page";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { rich, t } from "@/lib/i18n";
import type { Pickup } from "@/lib/services/api/pickups/pickups.api";
import { cn } from "@/lib/utils/cn";

/** Instead of a form that could only make a second order. */
export function PickupOver({
  pickup: { reference, ticketReference },
}: {
  pickup: Pickup;
}) {
  return (
    <Page>
      <h1 className="text-2xl font-bold lg:text-3xl">{reference}</h1>
      <Alert>
        <AlertTitle>
          {ticketReference
            ? t("This bag is an order already")
            : t("This request was cancelled")}
        </AlertTitle>
        <AlertDescription>
          <p>
            {ticketReference
              ? rich("It became {link}. Nothing has to be weighed again.", {
                  link: (
                    <Link
                      to="/tickets/$reference"
                      params={{ reference: ticketReference }}
                    >
                      {ticketReference}
                    </Link>
                  ),
                })
              : t(
                  "If the laundry came anyway, take it in as a new ticket, without this request.",
                )}
          </p>
        </AlertDescription>
      </Alert>
      <Link
        to="/pickups"
        className={cn(buttonVariants({ variant: "outline" }), "self-start")}
      >
        {t("All home pickups")}
      </Link>
    </Page>
  );
}
