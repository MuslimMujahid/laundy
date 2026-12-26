import { hashKey, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { getApiError, getErrorStatus } from "@/lib/services/api/api";
import {
  shopQueryKeys,
  shopSessionQueryOptions,
} from "@/lib/services/api/shop/shop.queries";

/**
 * Removes shop data from a shared computer when the session ends or passes to
 * someone else, here or in another tab. While `isLeaving` is true the caller
 * must render no shop data.
 */
export function useLeaveShop(membershipId: string | undefined) {
  const queryClient = useQueryClient();
  const [signInPage, setSignInPage] = useState<string | null>(null);
  const [isRefusedAsSomeoneElse, setIsRefusedAsSomeoneElse] = useState(false);
  const [firstMembershipId, setFirstMembershipId] = useState(membershipId);

  const leave = useCallback(
    (page: "/sign-in" | "/sign-in?reason=idle" = "/sign-in") =>
      setSignInPage(page),
    [],
  );

  if (firstMembershipId === undefined && membershipId !== undefined) {
    setFirstMembershipId(membershipId);
  }

  // Someone else signed in from another tab, so no request ever failed.
  const isSomeoneElse =
    isRefusedAsSomeoneElse ||
    (firstMembershipId !== undefined &&
      membershipId !== undefined &&
      membershipId !== firstMembershipId);

  const isLeaving = signInPage !== null || isSomeoneElse;

  // Any 401 means the session is over, whichever request noticed it. After a
  // 403 the session decides whether anything of the shop may still be shown.
  useEffect(() => {
    const { queryKey } = shopSessionQueryOptions();

    function handleError(error: unknown) {
      if (getErrorStatus(error) === 401) {
        leave();
      } else if (getApiError(error)?.code === "SESSION_CHANGED") {
        setIsRefusedAsSomeoneElse(true);
      } else if (getErrorStatus(error) === 403) {
        void queryClient.invalidateQueries({ queryKey });
      }
    }

    const sessionHash = hashKey(queryKey);

    const unsubscribers = [
      queryClient.getQueryCache().subscribe((event) => {
        if (event.type === "updated" && event.action.type === "error") {
          const { error } = event.action;
          const isSession = event.query.queryHash === sessionHash;

          // Asking for the session again because of its own 403 never ends.
          if (!isSession || getErrorStatus(error) !== 403) {
            handleError(error);
          }
        }
      }),
      queryClient.getMutationCache().subscribe((event) => {
        if (event.type === "updated" && event.action.type === "error") {
          handleError(event.action.error);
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
      window.location.replace(signInPage ?? "/");
    }
  }, [isLeaving, signInPage, queryClient]);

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
