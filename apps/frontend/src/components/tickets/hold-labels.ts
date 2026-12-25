import type {
  HoldKind,
  HoldProof,
} from "@/lib/services/api/tickets/tickets.api";

export const HOLD_LABELS: Record<HoldKind, string> = {
  lost_ticket: "Lost ticket",
  dispute: "Dispute",
};

export const PROOF_LABELS: Record<HoldProof, string> = {
  ticket_copy: "A photo or copy of the ticket",
  phone_check: "An answered call or message to the number on the ticket",
};
