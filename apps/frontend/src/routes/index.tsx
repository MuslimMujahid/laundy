import { createFileRoute, Navigate } from "@tanstack/react-router";
import { Overview } from "@/components/overview/overview";
import { Page } from "@/components/shop/page";
import { ShopLayout } from "@/components/shop/shop-layout";
import { Intake } from "@/components/tickets/intake";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "New ticket · Laundy" }] }),
  component: HomePage,
});

/** Staff take in orders here. An owner elsewhere sees how the shop is doing. */
function HomePage() {
  return (
    <ShopLayout>
      {(session) => {
        const { shop, membershipId, roles, context } = session;

        if (context === "remote") {
          return <Overview key={membershipId} session={session} />;
        }

        if (roles.includes("counter")) {
          return (
            <Intake key={shop.id} shop={shop} membershipId={membershipId} />
          );
        }

        if (roles.length > 0) {
          return <Navigate to="/tickets" replace />;
        }

        return (
          <Page>
            <Alert>
              <AlertTitle>Tickets can&apos;t be taken in here</AlertTitle>
              <AlertDescription>
                This account has no role at this shop yet. Ask the owner for
                one.
              </AlertDescription>
            </Alert>
          </Page>
        );
      }}
    </ShopLayout>
  );
}
