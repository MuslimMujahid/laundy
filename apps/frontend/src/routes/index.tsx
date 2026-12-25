import { createFileRoute } from "@tanstack/react-router";
import { ShopLayout } from "@/components/shop/shop-layout";
import { Intake } from "@/components/tickets/intake";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "New ticket · Laundy" }] }),
  component: IntakePage,
});

function IntakePage() {
  return (
    <ShopLayout>
      {({ shop, membershipId, roles, context }) => {
        if (context === "shop" && roles.includes("counter")) {
          return (
            <Intake key={shop.id} shop={shop} membershipId={membershipId} />
          );
        }

        return (
          <Alert>
            <AlertTitle>Tickets can&apos;t be taken in here</AlertTitle>
            <AlertDescription>
              {context === "shop"
                ? "Only counter staff can take in orders. You can find a ticket by its reference."
                : "Orders can only be taken in at the shop."}
            </AlertDescription>
          </Alert>
        );
      }}
    </ShopLayout>
  );
}
