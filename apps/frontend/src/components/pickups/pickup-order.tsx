import { useQuery } from "@tanstack/react-query";
import { Loading } from "@/components/brand/loading";
import { LoadFailure } from "@/components/shop/load-failure";
import { Page } from "@/components/shop/page";
import { Intake } from "@/components/tickets/intake";
import { t } from "@/lib/i18n";
import { isRefused } from "@/lib/services/api/api";
import { pickupQueryOptions } from "@/lib/services/api/pickups/pickups.queries";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";

type PickupOrderProps = Pick<ShopSession, "shop" | "membershipId"> & {
  pickupId: string;
};

/** Takes in the order of a bag that was fetched. */
export function PickupOrder({
  pickupId,
  shop,
  membershipId,
}: PickupOrderProps) {
  const query = useQuery(pickupQueryOptions(pickupId, membershipId));
  const pickup = isRefused(query.error) ? undefined : query.data?.data;

  if (pickup) {
    return <Intake shop={shop} membershipId={membershipId} pickup={pickup} />;
  }

  return (
    <Page>
      <h1 className="text-2xl font-bold lg:text-3xl">{t("New ticket")}</h1>
      {query.errorUpdateCount > 0 ? (
        <LoadFailure
          title={t("Couldn't load the request")}
          error={query.error}
          isRetrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <Loading>{t("Loading the request…")}</Loading>
      )}
    </Page>
  );
}
