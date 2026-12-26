import { createFileRoute } from "@tanstack/react-router";
import { TwoStep } from "@/components/account/two-step";
import { Page } from "@/components/shop/page";
import { ShopLayout } from "@/components/shop/shop-layout";

export const Route = createFileRoute("/two-step")({
  head: () => ({ meta: [{ title: "Two-step sign-in · Laundy" }] }),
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
