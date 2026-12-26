import {
  queryOptions,
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { isOutcomeUnknown } from "@/lib/services/api/api";
import type { ApiResponse } from "@/lib/services/api/api.types";
import {
  addStaffMember,
  changeAccess,
  createPasswordLink,
  getStaff,
  resetSecondFactor,
  type StaffMember,
} from "./staff.api";

export const staffQueryKeys = { all: ["staff"] as const };

export const staffQueryOptions = () =>
  queryOptions({ queryKey: staffQueryKeys.all, queryFn: getStaff });

/** Shows the person at once, also if the list can't be loaded again. */
async function showMember(
  queryClient: QueryClient,
  { data: saved }: ApiResponse<StaffMember>,
): Promise<void> {
  const { queryKey } = staffQueryOptions();

  // A request already on its way may carry the list from before.
  await queryClient.cancelQueries({ queryKey });

  queryClient.setQueryData(queryKey, (shown) => {
    if (!shown) {
      return shown;
    }

    const isListed = shown.data.some(
      ({ membershipId }) => membershipId === saved.membershipId,
    );

    return {
      ...shown,
      data: isListed
        ? shown.data.map((member) =>
            member.membershipId === saved.membershipId ? saved : member,
          )
        : [...shown.data, saved],
    };
  });

  void queryClient.invalidateQueries({ queryKey });
}

/** The page may have shown something that isn't true any more. */
function reloadAfterRefusal(queryClient: QueryClient, error: Error): void {
  if (!isOutcomeUnknown(error)) {
    void queryClient.invalidateQueries(staffQueryOptions());
  }
}

/** Fails at once while offline, so nothing changes after the owner left. */
function useStaffMutation<Variables>(
  mutationFn: (variables: Variables) => Promise<ApiResponse<StaffMember>>,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    networkMode: "always",
    onSuccess: (saved) => showMember(queryClient, saved),
    onError: (error) => reloadAfterRefusal(queryClient, error),
  });
}

export const useAddStaffMember = () => useStaffMutation(addStaffMember);

export const useChangeAccess = () => useStaffMutation(changeAccess);

export const useResetSecondFactor = () => useStaffMutation(resetSecondFactor);

/** Nothing keeps the link once the page has let go of it. */
export function useCreatePasswordLink() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createPasswordLink,
    networkMode: "always",
    gcTime: 0,
    onError: (error) => reloadAfterRefusal(queryClient, error),
  });
}
