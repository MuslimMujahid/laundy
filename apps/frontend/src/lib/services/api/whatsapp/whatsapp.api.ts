import { api } from "@/lib/services/api/api";
import type { ApiResponse } from "@/lib/services/api/api.types";

export type WhatsappStatus = {
  /** Whether customers get messages, as far as the shop is concerned. */
  isOn: boolean;
  link:
    | { state: "linked"; phone: string | null }
    /** Never connected, or disconnected on the phone. */
    | { state: "unlinked" }
    /** The server doesn't get an answer about it. */
    | { state: "unavailable" }
    /** The server has no WhatsApp service. */
    | { state: "not_set_up" };
  /** Every message, for an order that doesn't exist. */
  examples: Record<
    "received" | "ready" | "paid" | "readyForDelivery" | "onTheWay",
    string
  >;
};

export type WhatsappQr = {
  /** A picture in Base64. */
  png: string;
  expiresInSeconds: number;
};

/** The server first waits for WhatsApp. */
const SLOW = { timeout: 60_000 } as const;

export async function getWhatsappStatus(): Promise<
  ApiResponse<WhatsappStatus>
> {
  const response = await api.get<ApiResponse<WhatsappStatus>>("/whatsapp");

  return response.data;
}

/** No code means that the number is connected already. */
export async function createWhatsappQr(
  membershipId: string,
): Promise<ApiResponse<{ qr: WhatsappQr | null }>> {
  const response = await api.post<ApiResponse<{ qr: WhatsappQr | null }>>(
    "/whatsapp/qr",
    { membershipId },
    SLOW,
  );

  return response.data;
}

export type SwitchWhatsappVariables = {
  membershipId: string;
  /** Turning it off also disconnects the number. */
  to: "on" | "off";
};

export async function switchWhatsapp({
  membershipId,
  to,
}: SwitchWhatsappVariables): Promise<ApiResponse<WhatsappStatus>> {
  const response = await api.post<ApiResponse<WhatsappStatus>>(
    `/whatsapp/${to}`,
    { membershipId },
    SLOW,
  );

  return response.data;
}
