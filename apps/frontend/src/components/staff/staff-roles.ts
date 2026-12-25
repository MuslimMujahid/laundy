import { z } from "zod";
import type { StaffRole } from "@/lib/services/api/shop/shop.api";

export const STAFF_ROLES = ["counter", "processing", "owner"] as const;

export const ROLE_LABELS: Record<StaffRole, string> = {
  counter: "Counter",
  processing: "Processing",
  owner: "Owner",
};

export const ROLE_HINTS: Record<StaffRole, string> = {
  counter: "Takes in orders, records payments and hands over laundry.",
  processing: "Starts and finishes the services.",
  owner: "Sets prices and staff access, corrects orders and settles disputes.",
};

export const rolesSchema = z
  .array(z.enum(STAFF_ROLES))
  .min(1, "Choose at least one");
