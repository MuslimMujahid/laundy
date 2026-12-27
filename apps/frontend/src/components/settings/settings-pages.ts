import { t } from "@/lib/i18n";

/** Everything that an owner sets up, in the order of the list and the menu. */
export const SETTINGS_PAGES = [
  {
    to: "/settings/shop",
    name: () => t("Shop"),
    description: () =>
      t("The language, and what every nota says about the shop"),
  },
  {
    to: "/settings/prices",
    name: () => t("Prices"),
    description: () => t("The services, and what each of them costs"),
  },
  {
    to: "/settings/promos",
    name: () => t("Promos"),
    description: () => t("The discounts that staff can give"),
  },
  {
    to: "/settings/delivery",
    name: () => t("Pickup and delivery"),
    description: () =>
      t("Whether you fetch and bring laundry, and what that costs"),
  },
  {
    to: "/settings/staff",
    name: () => t("Staff"),
    description: () => t("Who can sign in, and what they may do"),
  },
  {
    to: "/settings/computers",
    name: () => t("Computers"),
    description: () => t("Where staff can sign in"),
  },
  {
    to: "/settings/whatsapp",
    name: () => t("WhatsApp messages"),
    description: () => t("The shop's number, and what customers get from it"),
  },
] as const;
