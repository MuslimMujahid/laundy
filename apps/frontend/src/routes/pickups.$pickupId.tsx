import { createFileRoute } from "@tanstack/react-router";
import { PickupOrder } from "@/components/pickups/pickup-order";
import { PickupsForCounter } from "@/components/pickups/pickups-for-counter";
import { t } from "@/lib/i18n";

/** Weighs a bag that was fetched. */
export const Route = createFileRoute("/pickups/$pickupId")({
  head: () => ({ meta: [{ title: `${t("New ticket")} · Laundy` }] }),
  component: PickupOrderPage,
});

function PickupOrderPage() {
  const { pickupId } = Route.useParams();

  return (
    <PickupsForCounter>
      {({ shop, membershipId }) => (
        <PickupOrder
          key={`${membershipId} ${pickupId}`}
          pickupId={pickupId}
          shop={shop}
          membershipId={membershipId}
        />
      )}
    </PickupsForCounter>
  );
}
