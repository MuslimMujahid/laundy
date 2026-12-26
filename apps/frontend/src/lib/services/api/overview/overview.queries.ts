import { queryOptions } from "@tanstack/react-query";
import { readMoment } from "@/lib/utils/moment";
import { getOverview } from "./overview.api";

export const overviewQueryOptions = (membershipId: string) =>
  queryOptions({
    queryKey: ["overview", membershipId],
    queryFn: async () => {
      // From before the request, so the lists never count as newer than they are.
      const askedAt = readMoment();

      return { ...(await getOverview(membershipId)), askedAt };
    },
    refetchInterval: 60_000,
  });
