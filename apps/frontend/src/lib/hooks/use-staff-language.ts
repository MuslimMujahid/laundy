import { useLayoutEffect } from "react";
import { showLanguage, type Language } from "@/lib/i18n";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import { useSetLanguage } from "@/lib/services/api/shop/shop.queries";

/**
 * Shows the shop in the language that the signed-in person chose, on whichever
 * computer that was. Until they choose one, it is the one of the browser.
 */
export function useStaffLanguage(session: ShopSession | undefined) {
  const { mutate, isPending, error } = useSetLanguage();
  const membershipId = session?.membershipId;
  const saved = session?.language;

  // Before anything is painted in the language of whoever was here before.
  useLayoutEffect(() => {
    if (saved) {
      showLanguage(saved);
    }
  }, [membershipId, saved]);

  return {
    isChanging: isPending,
    failure: error,
    choose: (language: Language) => {
      if (membershipId === undefined) {
        showLanguage(language);
      } else {
        mutate({ membershipId, language });
      }
    },
  };
}
