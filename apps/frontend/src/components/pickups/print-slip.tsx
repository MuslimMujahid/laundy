import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { PaperSheet } from "@/components/nota/paper-sheet";
import { PickupSlip } from "@/components/nota/pickup-slip";
import { t } from "@/lib/i18n";
import type { Pickup } from "@/lib/services/api/pickups/pickups.api";
import { pickupQueryOptions } from "@/lib/services/api/pickups/pickups.queries";

// Indonesian, because staff can save the paper as a file under this name.
const SHEET_NAME = "Jemput";

type SlipPrintOptions = {
  pickupId: string;
  membershipId: string;
  shopName: string;
  timeZone: string;
};

/** Prints the slip of a request without leaving the page. */
export function useSlipPrint({
  pickupId,
  membershipId,
  shopName,
  timeZone,
}: SlipPrintOptions) {
  const queryClient = useQueryClient();
  const [isPreparing, setIsPreparing] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [pickup, setPickup] = useState<Pickup | null>(null);
  const clear = useCallback(() => setPickup(null), []);
  const isHere = useRef(false);

  useEffect(() => {
    isHere.current = true;

    return () => {
      isHere.current = false;
    };
  }, []);

  /** Asks the server first. A colleague may have just changed the address. */
  async function print() {
    setIsPreparing(true);
    setFailure(null);

    let latest: Pickup;

    try {
      const { data } = await queryClient.fetchQuery({
        ...pickupQueryOptions(pickupId, membershipId),
        staleTime: 0,
        retry: false,
        networkMode: "always",
      });

      latest = data;
    } catch {
      setIsPreparing(false);

      setFailure(
        t(
          "Nothing was printed, because the server didn't confirm that it is up to date. Try again.",
        ),
      );

      return;
    }

    if (!isHere.current) {
      return;
    }

    if (latest.endedAt) {
      setIsPreparing(false);

      setFailure(
        `${t("Nothing was printed.")} ${t("This request is over by now.")}`,
      );

      return;
    }

    // It has to be on the page before the print window looks at it.
    flushSync(() => {
      setIsPreparing(false);
      setPickup(latest);
    });

    window.print();
  }

  return {
    isPreparing,
    failure,
    print,
    /** Has to be on the page once. */
    sheet: pickup ? (
      <PaperSheet title={`${SHEET_NAME} ${pickup.reference}`} onPrinted={clear}>
        <PickupSlip pickup={pickup} shopName={shopName} timeZone={timeZone} />
      </PaperSheet>
    ) : null,
  };
}
