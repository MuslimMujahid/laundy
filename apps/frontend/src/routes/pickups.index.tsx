import { createFileRoute } from "@tanstack/react-router";
import { Pickups } from "@/components/pickups/pickups";
import { PickupsForCounter } from "@/components/pickups/pickups-for-counter";
import { t } from "@/lib/i18n";

export const Route = createFileRoute("/pickups/")({
  head: () => ({ meta: [{ title: `${t("Home pickups")} · Laundy` }] }),
  component: PickupsPage,
});

function PickupsPage() {
  return (
    <PickupsForCounter>
      {({ shop, membershipId }) => (
        <Pickups key={membershipId} shop={shop} membershipId={membershipId} />
      )}
    </PickupsForCounter>
  );
}
