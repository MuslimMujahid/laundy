import { z } from "zod";
import { t, textKey } from "@/lib/i18n";
import type { StaffRole } from "@/lib/services/api/shop/shop.api";

export const STAFF_ROLES = ["counter", "processing", "owner"] as const;

export const ROLE_LABELS: Record<StaffRole, () => string> = {
  counter: () => t("Counter"),
  processing: () => t("Processing"),
  owner: () => t("Owner"),
};

export const ROLE_HINTS: Record<StaffRole, () => string> = {
  counter: () => t("Takes in orders, records payments and hands over laundry."),
  processing: () => t("Starts and finishes the services."),
  owner: () =>
    t("Sets prices and staff access, corrects orders and settles disputes."),
};

export const rolesSchema = z
  .array(z.enum(STAFF_ROLES))
  .min(1, textKey("Choose at least one"));
