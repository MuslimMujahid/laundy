import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { isRefused } from "@/lib/services/api/api";
import { overviewQueryOptions } from "@/lib/services/api/overview/overview.queries";
import type { Moment } from "@/lib/utils/moment";
import { useIsOnline } from "./use-is-online";

type Failure = {
  /** The snapshot that couldn't be replaced, known by when it was asked for. */
  askedAt: Moment | undefined;
  isRefusal: boolean;
};

/**
 * Loads the overview, and remembers a failed refresh until one succeeds. The
 * query forgets it as soon as it tries again, long before there is an answer.
 */
export function useOverview(membershipId: string) {
  const query = useQuery(overviewQueryOptions(membershipId));
  const isOnline = useIsOnline();
  const [lastFailure, setLastFailure] = useState<Failure | null>(null);

  const askedAt = query.data?.askedAt;
  const known = lastFailure?.askedAt === askedAt ? lastFailure : null;
  const isRefusal = known?.isRefusal === true || isRefused(query.error);

  // A failed attempt counts at once, not only after the last one.
  const hasFailed =
    known !== null || !isOnline || query.isError || query.failureCount > 0;

  if (hasFailed && known?.isRefusal !== isRefusal) {
    setLastFailure({ askedAt, isRefusal });
  }

  return {
    query,
    /** Gone after a refusal such as 403, which replaces what was shown. */
    snapshot: isRefusal ? undefined : query.data,
    hasFailed,
    isRefusal,
  };
}
