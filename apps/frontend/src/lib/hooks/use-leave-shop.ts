import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { getApiError, getErrorStatus } from "@/lib/services/api/api";
import { shopQueryKeys } from "@/lib/services/api/shop/shop.queries";

/**
 * Removes shop data from a shared computer when the session ends or passes to
 * someone else, here or in another tab. While `isLeaving` is true the caller
 * must render no shop data.
 */
export function useLeaveShop(membershipId: string | undefined) {
  const queryClient = useQueryClient();
  const [hasSignedOut, setHasSignedOut] = useState(false);
  const [isRefusedAsSomeoneElse, setIsRefusedAsSomeoneElse] = useState(false);
  const [firstMembershipId, setFirstMembershipId] = useState(membershipId);
  const leave = useCallback(() => setHasSignedOut(true), []);

  if (firstMembershipId === undefined && membershipId !== undefined) {
    setFirstMembershipId(membershipId);
  }

  // Someone else signed in from another tab, so no request ever failed.
  const isSomeoneElse =
    isRefusedAsSomeoneElse ||
    (firstMembershipId !== undefined &&
      membershipId !== undefined &&
      membershipId !== firstMembershipId);

  const isLeaving = hasSignedOut || isSomeoneElse;

  // Any 401 means the session is over, whichever request noticed it.
  useEffect(() => {
    const unsubscribers = [
      queryClient.getQueryCache().subscribe((event) => {
        if (
          event.type === "updated" &&
          event.action.type === "error" &&
          getErrorStatus(event.action.error) === 401
        ) {
          leave();
        }
      }),
      queryClient.getMutationCache().subscribe((event) => {
        if (event.type !== "updated" || event.action.type !== "error") {
          return;
        }

        const { error } = event.action;

        if (getErrorStatus(error) === 401) {
          leave();
        } else if (getApiError(error)?.code === "SESSION_CHANGED") {
          setIsRefusedAsSomeoneElse(true);
        }
      }),
    ];

    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [queryClient, leave]);

  // TanStack Query only notices when a tab is shown again. Moving between two
  // windows that both stay visible must recheck the session too.
  useEffect(() => {
    function recheckSession() {
      void queryClient.invalidateQueries({ queryKey: shopQueryKeys.session() });
    }

    window.addEventListener("focus", recheckSession);

    return () => window.removeEventListener("focus", recheckSession);
  }, [queryClient]);

  // Runs after the shop data has left the page, so the browser can't keep a
  // copy of it for its Back button. Loading a new page also empties memory.
  useEffect(() => {
    if (isLeaving) {
      queryClient.clear();
      window.location.replace(hasSignedOut ? "/sign-in" : "/");
    }
  }, [isLeaving, hasSignedOut, queryClient]);

  // Back can restore a page from memory without asking the backend anything.
  useEffect(() => {
    function handlePageShow(event: PageTransitionEvent) {
      if (event.persisted) {
        window.location.reload();
      }
    }

    window.addEventListener("pageshow", handlePageShow);

    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  return { isLeaving, leave };
}
