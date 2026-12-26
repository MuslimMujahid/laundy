import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { shopQueryKeys } from "@/lib/services/api/shop/shop.queries";
import {
  createWhatsappQr,
  getWhatsappStatus,
  switchWhatsapp,
} from "./whatsapp.api";

const whatsappQueryKeys = {
  status: ["whatsapp", "status"] as const,
  qr: (membershipId: string) => ["whatsapp", "qr", membershipId] as const,
};

/** Asks more often while someone is holding a phone in front of the code. */
export const whatsappStatusQueryOptions = ({
  isConnecting,
}: {
  isConnecting: boolean;
}) =>
  queryOptions({
    queryKey: whatsappQueryKeys.status,
    queryFn: getWhatsappStatus,
    refetchInterval: isConnecting ? 3000 : 60_000,
  });

/** Enough to find the phone and the right menu, about five minutes. */
const MAX_QR_CODES = 10;

/** A code only works for a short time, so the next one replaces it. */
export const whatsappQrQueryOptions = (membershipId: string) =>
  queryOptions({
    queryKey: whatsappQueryKeys.qr(membershipId),
    queryFn: () => createWhatsappQr(membershipId),
    // Never kept: whoever scans a code connects their number to this shop.
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchInterval: ({ state }) => {
      const qr = state.status === "success" ? state.data?.data.qr : null;

      return qr && state.dataUpdateCount < MAX_QR_CODES
        ? qr.expiresInSeconds * 1000
        : false;
    },
  });

/** Fails at once while offline, so nothing changes after the owner left. */
export function useSwitchWhatsapp() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: switchWhatsapp,
    networkMode: "always",
    // Also after a failure: messages can be off while the number is still
    // connected. Both only say how things should be, so repeating is safe.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: whatsappQueryKeys.status }),
        // The form for a new ticket asks for it only while messages are on.
        queryClient.invalidateQueries({ queryKey: shopQueryKeys.session() }),
      ]),
  });
}
