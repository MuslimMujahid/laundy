import { createFileRoute } from "@tanstack/react-router";
import { TwoStep } from "@/components/account/two-step";
import { Page } from "@/components/shop/page";
import { ShopLayout } from "@/components/shop/shop-layout";
import { t } from "@/lib/i18n";

export const Route = createFileRoute("/two-step")({
  head: () => ({ meta: [{ title: `${t("Two-step sign-in")} · Laundy` }] }),
  component: TwoStepPage,
});

function TwoStepPage() {
  return (
    <ShopLayout>
      {(session) => (
        <Page>
          <TwoStep session={session} />
        </Page>
      )}
    </ShopLayout>
  );
}
