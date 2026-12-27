import { createFileRoute } from "@tanstack/react-router";
import { reportSearchSchema } from "@/components/reports/report-period";
import { Reports } from "@/components/reports/reports";
import { Page } from "@/components/shop/page";
import { ShopLayout } from "@/components/shop/shop-layout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { t } from "@/lib/i18n";

export const Route = createFileRoute("/reports")({
  validateSearch: reportSearchSchema,
  head: () => ({ meta: [{ title: `${t("Reports")} · Laundy` }] }),
  component: ReportsPage,
});

function ReportsPage() {
  const search = Route.useSearch();

  return (
    <ShopLayout>
      {(session) =>
        session.roles.includes("owner") ? (
          <Reports
            key={session.membershipId}
            session={session}
            search={search}
          />
        ) : (
          <Page>
            <Alert>
              <AlertTitle>{t("Reports can't be viewed here")}</AlertTitle>
              <AlertDescription>
                {t("Only the owner sees how the shop is doing.")}
              </AlertDescription>
            </Alert>
          </Page>
        )
      }
    </ShopLayout>
  );
}
