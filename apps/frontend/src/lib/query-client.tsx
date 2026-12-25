import {
  environmentManager,
  MutationCache,
  QueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import axios from "axios";

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: { invalidateQueries: QueryKey[] };
  }
}

const MAX_RETRIES = 3;

/** Retries only failures that may pass on their own. */
function shouldRetry(failureCount: number, error: Error): boolean {
  // Retrying on the server would delay the page.
  if (environmentManager.isServer() || failureCount >= MAX_RETRIES) {
    return false;
  }

  if (!axios.isAxiosError(error)) {
    return true;
  }

  // The user has already waited for the full timeout.
  if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
    return false;
  }

  const status = error.response?.status;

  // 4xx means the request itself is the problem, such as being signed out.
  return (
    status === undefined || status === 408 || status === 429 || status >= 500
  );
}

/**
 * Every load asks the server again. The default of 0 only does so while the
 * computer's clock moves forward: once it is set back, old data counts as new,
 * and a check whether something was saved would read the copy from before.
 */
const ALWAYS_STALE = Number.NEGATIVE_INFINITY;

export function createQueryClient() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: shouldRetry, staleTime: ALWAYS_STALE },
    },
    mutationCache: new MutationCache({
      onSettled: (_, __, ___, ____, context) => {
        for (const queryKey of context.meta?.invalidateQueries ?? []) {
          void queryClient.invalidateQueries({ queryKey });
        }
      },
    }),
  });

  return queryClient;
}
