import type { Language } from "@/lib/i18n";
import { api } from "../api";

export type SetShopLanguageVariables = {
  membershipId: string;
  language: Language;
};

/** For everyone in the shop and its customers. Repeating it is safe. */
export async function setShopLanguage(
  variables: SetShopLanguageVariables,
): Promise<void> {
  await api.put("/shop-language", variables);
}
