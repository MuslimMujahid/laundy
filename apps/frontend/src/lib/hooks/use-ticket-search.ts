import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import { ticketQueryKeys } from "@/lib/services/api/tickets/tickets.queries";

/**
 * What this person looks for, or null. Only kept in the page's memory, beside
 * the shop's other data, so it goes away with a sign-out. In the address or in
 * storage it would show whom staff looked for to the next person here.
 */
export function useTicketSearch(membershipId: string) {
  const queryClient = useQueryClient();
  const queryKey = ticketQueryKeys.searchText(membershipId);

  const { data = null } = useQuery<string | null>({
    queryKey,
    queryFn: skipToken,
    staleTime: Infinity,
    gcTime: Infinity,
  });

  function setText(text: string | null) {
    if (text !== null && text === data) {
      void queryClient.invalidateQueries({
        queryKey: ticketQueryKeys.search({ membershipId, query: text }),
      });
    }

    queryClient.setQueryData<string | null>(queryKey, text);
  }

  return { text: data, setText };
}
