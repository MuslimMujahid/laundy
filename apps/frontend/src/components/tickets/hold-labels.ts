import { t } from "@/lib/i18n";
import type {
  HoldKind,
  HoldProof,
} from "@/lib/services/api/tickets/tickets.api";

export const HOLD_LABELS: Record<HoldKind, () => string> = {
  lost_ticket: () => t("Lost ticket"),
  dispute: () => t("Dispute"),
};

export const PROOF_LABELS: Record<HoldProof, () => string> = {
  ticket_copy: () => t("A photo or copy of the ticket"),
  phone_check: () =>
    t("An answered call or message to the number on the ticket"),
};
