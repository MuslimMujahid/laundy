import { useQueryClient } from "@tanstack/react-query";
import { PrinterIcon } from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import { flushSync } from "react-dom";
import { singlePress } from "@/components/forms/single-press";
import { Button } from "@/components/ui/button";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { t } from "@/lib/i18n";
import { shopDetailsQueryOptions } from "@/lib/services/api/shop-details/shop-details.queries";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { ticketQueryOptions } from "@/lib/services/api/tickets/tickets.queries";
import { BagPaper } from "./bag-paper";
import { CourierSlip } from "./courier-slip";
import { Nota } from "./nota";
import { PaperSheet } from "./paper-sheet";
import { whyNoPaper } from "./why-no-paper";

/** For the customer, on the bag, and for whoever brings it. */
export type PaperKind = "nota" | "bag" | "courier";

/** Staff can save the papers as a file, which then gets this name. */
const SHEET_NAMES: Record<PaperKind, (reference: string) => string> = {
  nota: (reference) => t("Nota {reference}", { reference }),
  bag: (reference) => t("Bag {reference}", { reference }),
  courier: (reference) => t("Delivery {reference}", { reference }),
};

export const BOTH_PAPERS: PaperKind[] = ["nota", "bag"];

type PaperPrintOptions = { ticket: Ticket; shopName: string };

export type PaperPrint = ReturnType<typeof usePaperPrint>;

type Sheet = Omit<ComponentProps<typeof Nota>, "ticket"> & {
  ticket: Ticket;
  papers: PaperKind[];
};

/** Prints the papers of a ticket without leaving the page. */
export function usePaperPrint({ ticket, shopName }: PaperPrintOptions) {
  const { reference } = ticket;
  const queryClient = useQueryClient();
  const isOnline = useIsOnline();
  const [isPreparing, setIsPreparing] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [hasPrinted, setHasPrinted] = useState(false);

  const [sheet, setSheet] = useState<Sheet | null>(null);
  const clear = useCallback(() => setSheet(null), []);

  // Staff may have gone on to another ticket before the answer is there.
  const isHere = useRef(false);

  useEffect(() => {
    isHere.current = true;

    return () => {
      isHere.current = false;
    };
  }, []);

  /**
   * Asks the server first. A colleague may have just taken the payment. Asks
   * once, because staff who are waiting can press again.
   */
  const load = () => {
    const now = { staleTime: 0, retry: false, networkMode: "always" } as const;

    return Promise.all([
      queryClient.fetchQuery({ ...ticketQueryOptions(reference), ...now }),
      queryClient.fetchQuery({ ...shopDetailsQueryOptions(), ...now }),
    ]);
  };

  async function print(papers: PaperKind[]) {
    setIsPreparing(true);
    setFailure(null);

    let loaded: Awaited<ReturnType<typeof load>>;

    try {
      loaded = await load();
    } catch {
      // Whatever went wrong, paper with an old payment status is worse.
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

    const [{ data: current }, { data: texts }] = loaded;
    const reasonForNone = whyNoPaper(current);

    if (reasonForNone !== null) {
      setIsPreparing(false);
      setFailure(`${t("Nothing was printed.")} ${reasonForNone}`);

      return;
    }

    // It has to be on the page before the print window looks at it.
    flushSync(() => {
      setIsPreparing(false);
      setHasPrinted(true);

      setSheet({
        ticket: current,
        shopName,
        texts,
        confirmedAt: Date.now(),
        papers,
      });
    });

    window.print();
  }

  return {
    hasPapers: whyNoPaper(ticket) === null,
    isOnline,
    isPreparing,
    failure,
    /** Whether the print window has been open. Paper may still be missing. */
    hasPrinted,
    print,
    /** Has to be on the page once, wherever the buttons are. */
    sheet: sheet ? <Papers {...sheet} onPrinted={clear} /> : null,
  };
}

function Papers({
  papers,
  onPrinted,
  ...nota
}: Sheet & { onPrinted: () => void }) {
  const { ticket } = nota;
  const [first = "nota"] = papers;

  return (
    <PaperSheet
      title={SHEET_NAMES[first](ticket.reference)}
      onPrinted={onPrinted}
    >
      {papers.map((paper) => {
        switch (paper) {
          case "nota":
            return <Nota key={paper} {...nota} />;
          case "bag":
            return <BagPaper key={paper} ticket={ticket} />;
          case "courier":
            return (
              <CourierSlip
                key={paper}
                ticket={ticket}
                shopName={nota.shopName}
              />
            );
        }
      })}
    </PaperSheet>
  );
}

type PaperButtonProps = Pick<
  ComponentProps<typeof Button>,
  "size" | "className" | "aria-describedby" | "children"
> & { print: PaperPrint; papers: PaperKind[] };

/** Opens the print window. Nothing for a ticket without papers. */
export function PaperButton({
  print: { hasPapers, isOnline, isPreparing, print },
  papers,
  children,
  ...props
}: PaperButtonProps) {
  return hasPapers ? (
    <Button
      variant="outline"
      focusableWhenDisabled
      disabled={!isOnline || isPreparing}
      {...props}
      {...singlePress(() => void print(papers))}
    >
      <PrinterIcon aria-hidden="true" />
      {children}
    </Button>
  ) : null;
}
