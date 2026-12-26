import { createFileRoute } from "@tanstack/react-router";
import { Page } from "@/components/shop/page";
import { ShopLayout } from "@/components/shop/shop-layout";
import { Staff } from "@/components/staff/staff";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export const Route = createFileRoute("/staff")({
  head: () => ({ meta: [{ title: "Staff · Laundy" }] }),
  component: StaffPage,
});

function StaffPage() {
  return (
    <ShopLayout>
      {({ shop, membershipId, roles, secondFactor }) =>
        roles.includes("owner") ? (
          <Staff
            membershipId={membershipId}
            hasSecondFactor={secondFactor}
            timeZone={shop.timeZone}
          />
        ) : (
          <Page>
            <Alert>
              <AlertTitle>Staff can&apos;t be changed here</AlertTitle>
              <AlertDescription>
                Only the owner decides who gets access.
              </AlertDescription>
            </Alert>
          </Page>
        )
      }
    </ShopLayout>
  );
}
