import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { Payments } from "@/components/payments/payments";
import { Page } from "@/components/shop/page";
import { ShopLayout } from "@/components/shop/shop-layout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { t } from "@/lib/i18n";

export const Route = createFileRoute("/payments")({
  validateSearch: z.object({
    /** A day at the shop. Today if it is left out. */
    day: z.iso.date().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: `${t("Payments")} · Laundy` }] }),
  component: PaymentsPage,
});

function PaymentsPage() {
  const { day } = Route.useSearch();

  return (
    <ShopLayout>
      {(session) =>
        session.roles.includes("owner") ? (
          <Payments key={session.membershipId} session={session} day={day} />
        ) : (
          <Page>
            <Alert>
              <AlertTitle>{t("Payments can't be viewed here")}</AlertTitle>
              <AlertDescription>
                {t("Only the owner sees what was paid on a day.")}
              </AlertDescription>
            </Alert>
          </Page>
        )
      }
    </ShopLayout>
  );
}
